import {
  aggregatePendingDemandItems,
  cleanIndianPhone,
  computePoDeliveryAudit,
  listPurchaseOrders,
  listRelayOrders,
  listSuppliers,
  matchSupplierInList,
  type PurchaseOrderItem,
  type RelayCounterpartyRole,
  type RelayOrderChannelType,
  type RelayOrderStatus,
  type TradeRelayItem,
  type TradeRelayOrder,
  type WholesalePurchaseOrder,
  type WholesaleSupplier,
} from '../db/wholesaleOrdersRepo';
import { formatUpiPaymentSection } from '../services/upiService';
import { formatINR } from '../utils/format';
import {
  localizeReadySlipUnit,
  normalizeReadySlipUnit,
  parseReadySlipText,
} from '../utils/readySlipParser';
import type { VaaniLedgerContext } from './localLedgerService';
import {
  getTradeRelayUiStrings,
  type WholesaleHubTab,
} from './tradeRelayI18n';
import type { SuggestedTradeRelayCard, VaaniLang, VaaniReply } from './types';
import { localizeCropByNameOrId } from './vaaniI18n';

function sanitizeSegment(raw: string | null | undefined): string {
  return String(raw ?? '')
    .replace(/[|;\n\r]+/g, ' ')
    .trim();
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ============================================================================
// 1. UNIFIED 4-CODE RELAY ENCODERS (100% BACKWARD-COMPATIBLE WITH BS-ORDER)
// ============================================================================

export function encodeCustomerOrderCode(params: {
  customerName: string;
  phone?: string | null;
  items: TradeRelayItem[];
}): string {
  const safeName = sanitizeSegment(params.customerName) || 'Customer';
  const safePhone = cleanIndianPhone(params.phone);
  const encodedItems = params.items
    .filter((it) => it.name.trim() && it.qty > 0)
    .map(
      (it) =>
        `${sanitizeSegment(it.name).replace(/:/g, ' ')}:${it.qty}:${sanitizeSegment(it.unit || 'kg')}`
    )
    .join(';');
  if (safePhone.length >= 10) {
    return `BS-ORDER|${safeName}|${safePhone}|${encodedItems}`;
  }
  return `BS-ORDER|${safeName}|${encodedItems}`;
}

export function encodeRetailRestockCode(params: {
  shopName: string;
  phone?: string | null;
  items: TradeRelayItem[];
}): string {
  const safeShop = sanitizeSegment(params.shopName) || 'Retail Shop';
  const safePhone = cleanIndianPhone(params.phone);
  const encodedItems = params.items
    .filter((it) => it.name.trim() && it.qty > 0)
    .map(
      (it) =>
        `${sanitizeSegment(it.name).replace(/:/g, ' ')}:${it.qty}:${sanitizeSegment(it.unit || 'kg')}`
    )
    .join(';');
  return `BS-RESTOCK|${safeShop}|${safePhone}|${encodedItems}`;
}

export function encodeFarmerHarvestCode(params: {
  farmerName: string;
  phone?: string | null;
  items: TradeRelayItem[];
  phiSafe?: boolean;
}): string {
  const safeFarmer = sanitizeSegment(params.farmerName) || 'Farmer';
  const safePhone = cleanIndianPhone(params.phone);
  const encodedItems = params.items
    .filter((it) => it.name.trim() && it.qty > 0)
    .map((it) => {
      const ratePart = it.rate && it.rate > 0 ? `:${it.rate}` : ':0';
      return `${sanitizeSegment(it.name).replace(/:/g, ' ')}:${it.qty}:${sanitizeSegment(it.unit || 'crate')}${ratePart}`;
    })
    .join(';');
  const phiTag = params.phiSafe ? 'PHI:SAFE' : 'PHI:NONE';
  return `BS-HARVEST|${safeFarmer}|${safePhone}|${encodedItems}|${phiTag}`;
}

export function encodeSupplierPoCode(params: {
  poCode: string;
  wholesalerName: string;
  items: PurchaseOrderItem[];
}): string {
  const safeCode = sanitizeSegment(params.poCode) || 'PO';
  const safeWholesaler = sanitizeSegment(params.wholesalerName) || 'Wholesaler';
  const encodedItems = params.items
    .filter((it) => it.name.trim() && it.orderedQty > 0)
    .map(
      (it) =>
        `${sanitizeSegment(it.name).replace(/:/g, ' ')}:${it.orderedQty}:${sanitizeSegment(it.unit || 'kg')}:${it.expectedRate || 0}`
    )
    .join(';');
  return `BS-PO|${safeCode}|${safeWholesaler}|${encodedItems}`;
}

// ============================================================================
// 2. UNIFIED 4-CODE RELAY PARSER (WITH LEGACY BS-ORDER & FREE-TEXT FALLBACK)
// ============================================================================

export type ParsedRelayProtocolKind =
  | 'BS-ORDER'
  | 'BS-RESTOCK'
  | 'BS-HARVEST'
  | 'BS-PO'
  | 'FREE_TEXT';

export interface ParsedRelayCodeResult {
  protocol: ParsedRelayProtocolKind;
  relayCode: string | null;
  channelType: RelayOrderChannelType;
  counterpartyRole: RelayCounterpartyRole;
  counterpartyName: string;
  counterpartyCompany: string | null;
  counterpartyPhone: string | null;
  items: TradeRelayItem[];
  estimatedTotal: number;
  phiSafeBadge: boolean;
}

function parseEncodedItemList(rawItemsStr: string, lang: VaaniLang): TradeRelayItem[] {
  const out: TradeRelayItem[] = [];
  const entries = rawItemsStr
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const entry of entries) {
    const parts = entry.split(':').map((p) => p.trim());
    const rawName = parts[0] || '';
    const qty = Number(parts[1]);
    const rawUnit = parts[2] || 'kg';
    const rate = parts[3] != null ? Number(parts[3]) : NaN;
    if (!rawName || !Number.isFinite(qty) || qty <= 0) continue;
    out.push({
      name: localizeCropByNameOrId(rawName, lang),
      qty: round2(qty),
      unit: normalizeReadySlipUnit(rawUnit),
      ...(Number.isFinite(rate) && rate > 0 ? { rate: round2(rate) } : {}),
    });
  }
  return out;
}

export function parseAnyRelayCode(
  rawText: string,
  lang: VaaniLang = 'en-IN'
): ParsedRelayCodeResult | null {
  const clean = (rawText || '').trim();
  if (!clean) return null;

  // 1. BS-HARVEST|<FarmerName>|<Phone>|<Crop>:<Qty>:<Unit>:<Rate>;...|PHI:<SAFE|NONE>
  const harvestMatch = /BS-HARVEST\|([^|\n\r]*)\|([^|\n\r]*)\|([^|\n\r]+)(?:\|(PHI:(?:SAFE|NONE)))?/i.exec(
    clean
  );
  if (harvestMatch) {
    const farmerName = harvestMatch[1].trim() || 'Farmer';
    const phone = cleanIndianPhone(harvestMatch[2]);
    const items = parseEncodedItemList(harvestMatch[3], lang);
    const phiSafeBadge = /PHI:SAFE/i.test(harvestMatch[4] || '');
    if (items.length > 0) {
      const estTotal = round2(items.reduce((s, it) => s + it.qty * (it.rate ?? 0), 0));
      return {
        protocol: 'BS-HARVEST',
        relayCode: harvestMatch[0].trim(),
        channelType: 'farmer_harvest',
        counterpartyRole: 'farmer',
        counterpartyName: farmerName,
        counterpartyCompany: null,
        counterpartyPhone: phone.length >= 10 ? phone : null,
        items,
        estimatedTotal: estTotal,
        phiSafeBadge,
      };
    }
  }

  // 2. BS-RESTOCK|<ShopName>|<Phone>|<Item>:<Qty>:<Unit>;...
  const restockMatch = /BS-RESTOCK\|([^|\n\r]*)\|([^|\n\r]*)\|([^\n\r]+)/i.exec(clean);
  if (restockMatch) {
    const shopName = restockMatch[1].trim() || 'Retail Shop';
    const phone = cleanIndianPhone(restockMatch[2]);
    const items = parseEncodedItemList(restockMatch[3], lang);
    if (items.length > 0) {
      const estTotal = round2(items.reduce((s, it) => s + it.qty * (it.rate ?? 0), 0));
      return {
        protocol: 'BS-RESTOCK',
        relayCode: restockMatch[0].trim(),
        channelType: 'retail_restock',
        counterpartyRole: 'retailer',
        counterpartyName: shopName,
        counterpartyCompany: shopName,
        counterpartyPhone: phone.length >= 10 ? phone : null,
        items,
        estimatedTotal: estTotal,
        phiSafeBadge: false,
      };
    }
  }

  // 3. BS-PO|<PO_No>|<Wholesaler>|<Item>:<Qty>:<Unit>:<Rate>;...
  const poMatch = /BS-PO\|([^|\n\r]*)\|([^|\n\r]*)\|([^\n\r]+)/i.exec(clean);
  if (poMatch) {
    const poCode = poMatch[1].trim() || 'PO';
    const wholesaler = poMatch[2].trim() || 'Wholesaler';
    const items = parseEncodedItemList(poMatch[3], lang);
    if (items.length > 0) {
      const estTotal = round2(items.reduce((s, it) => s + it.qty * (it.rate ?? 0), 0));
      return {
        protocol: 'BS-PO',
        relayCode: poCode,
        channelType: 'retail_restock',
        counterpartyRole: 'wholesaler',
        counterpartyName: wholesaler,
        counterpartyCompany: wholesaler,
        counterpartyPhone: null,
        items,
        estimatedTotal: estTotal,
        phiSafeBadge: false,
      };
    }
  }

  // 4. BS-ORDER (Supports BOTH new 4-segment BS-ORDER|<Customer>|<Phone>|<Items> AND legacy 3-segment BS-ORDER|<Customer>|<Items>)
  const orderLineMatch = /BS-ORDER\|([^\n\r]+)/i.exec(clean);
  if (orderLineMatch) {
    const segs = orderLineMatch[1].split('|').map((s) => s.trim());
    let customerName = 'Customer';
    let phone: string | null = null;
    let itemsSegment = '';

    if (segs.length >= 3 && segs[2].includes(':')) {
      customerName = segs[0] || 'Customer';
      const cleanedPh = cleanIndianPhone(segs[1]);
      phone = cleanedPh.length >= 10 ? cleanedPh : null;
      itemsSegment = segs[2];
    } else if (segs.length >= 2) {
      customerName = segs[0] || 'Customer';
      itemsSegment = segs[1];
    }

    const items = parseEncodedItemList(itemsSegment, lang);
    if (items.length > 0) {
      const estTotal = round2(items.reduce((s, it) => s + it.qty * (it.rate ?? 0), 0));
      return {
        protocol: 'BS-ORDER',
        relayCode: orderLineMatch[0].trim(),
        channelType: 'customer_order',
        counterpartyRole: 'customer',
        counterpartyName: customerName,
        counterpartyCompany: null,
        counterpartyPhone: phone,
        items,
        estimatedTotal: estTotal,
        phiSafeBadge: false,
      };
    }
  }

  // 5. Fallback: Free-form multi-item list via parseReadySlipText
  const phoneInText = cleanIndianPhone(/(\+?91[\s-]?)?[6-9]\d{9}/.exec(clean)?.[0]);
  const slipParsed = parseReadySlipText(clean, lang, [], 'wholesale');
  if (slipParsed.items.length > 0) {
    const items: TradeRelayItem[] = slipParsed.items.map((it) => ({
      name: it.name,
      qty: it.qty,
      unit: it.unit,
      ...(it.unitPrice > 0 ? { rate: it.unitPrice } : {}),
    }));
    const estTotal = round2(items.reduce((s, it) => s + it.qty * (it.rate ?? 0), 0));
    return {
      protocol: 'FREE_TEXT',
      relayCode: null,
      channelType: 'customer_order',
      counterpartyRole: 'customer',
      counterpartyName: slipParsed.customerName || 'Customer',
      counterpartyCompany: null,
      counterpartyPhone: phoneInText.length >= 10 ? phoneInText : null,
      items,
      estimatedTotal: estTotal,
      phiSafeBadge: /PHI\s*SAFE|VERIFIED\s+SAFE/i.test(clean),
    };
  }

  return null;
}

// ============================================================================
// 3. LOCALIZED WHATSAPP DISPATCH BUILDERS (ALL 7 LANGUAGES)
// ============================================================================

export function buildSupplierPoWhatsAppText(
  po: WholesalePurchaseOrder,
  wholesalerName: string,
  lang: VaaniLang
): string {
  const ui = getTradeRelayUiStrings(lang);
  const recipient = po.companyName
    ? `${po.contactName} (${po.companyName})`
    : po.contactName;
  const lines: string[] = [
    `BS VAANI — ${ui.waPoHeading} (${po.poCode})`,
    `${ui.waToLabel}: ${recipient}`,
  ];
  if (wholesalerName.trim()) {
    lines.push(`${ui.waFromLabel}: ${wholesalerName.trim()}`);
  }
  lines.push('');

  po.items.forEach((it, idx) => {
    const unitLbl = localizeReadySlipUnit(normalizeReadySlipUnit(it.unit), lang);
    const rateTxt =
      it.expectedRate > 0 ? ` @ ${formatINR(it.expectedRate)}/${unitLbl}` : '';
    lines.push(`${idx + 1}. ${it.name} — ${it.orderedQty} ${unitLbl}${rateTxt}`);
  });

  if (po.expectedTotal > 0) {
    lines.push('');
    lines.push(`${ui.waTotalLabel}: ${formatINR(po.expectedTotal)}`);
  }

  if (po.notes) {
    lines.push(po.notes);
  }

  lines.push('');
  lines.push(ui.waCodeHint);
  lines.push(
    encodeSupplierPoCode({
      poCode: po.poCode,
      wholesalerName: wholesalerName.trim() || 'Wholesaler',
      items: po.items,
    })
  );
  return lines.join('\n');
}

export function buildDeliveryShortageWhatsAppText(
  po: WholesalePurchaseOrder,
  lang: VaaniLang
): string {
  const ui = getTradeRelayUiStrings(lang);
  const audit = computePoDeliveryAudit(po.items, po.paidAmount);
  const recipient = po.companyName
    ? `${po.contactName} (${po.companyName})`
    : po.contactName;

  const lines: string[] = [
    `BS VAANI — ${ui.waShortageHeading} (${po.poCode})`,
    `${ui.waToLabel}: ${recipient}`,
    '',
  ];

  po.items.forEach((it, idx) => {
    const unitLbl = localizeReadySlipUnit(normalizeReadySlipUnit(it.unit), lang);
    const rec = it.receivedQty ?? it.orderedQty;
    const dmg = it.damagedQty ?? 0;
    const actRate = it.actualRate ?? it.expectedRate;
    lines.push(
      `${idx + 1}. ${it.name}: ${ui.orderedCol} ${it.orderedQty} ${unitLbl} | ${ui.receivedCol} ${rec} ${unitLbl}` +
        (dmg > 0 ? ` | ${ui.damagedCol} ${dmg}` : '') +
        (actRate > 0 ? ` | ${ui.actualRateCol} ${formatINR(actRate)}` : '')
    );
  });

  lines.push('');
  lines.push(
    `${ui.shortageSummaryLabel}: ${audit.totalShortageQty} + ${audit.totalDamagedQty} (${formatINR(audit.shortageValue)})`
  );
  if (audit.rateVariance !== 0) {
    const sign = audit.rateVariance > 0 ? '+' : '';
    lines.push(`${ui.rateVarianceLabel}: ${sign}${formatINR(audit.rateVariance)}`);
  }
  lines.push(`${ui.netPayableLabel}: ${formatINR(audit.netPayable)}`);
  lines.push(`${ui.waBalanceLabel}: ${formatINR(audit.balanceDue)}`);

  return lines.join('\n');
}

export function buildOrderStatusUpdateWhatsAppText(
  order: TradeRelayOrder,
  status: RelayOrderStatus,
  upiParams: Parameters<typeof formatUpiPaymentSection>[0] | null,
  lang: VaaniLang
): string {
  const ui = getTradeRelayUiStrings(lang);
  const statusMsg =
    status === 'accepted'
      ? ui.waOrderAcceptedMsg
      : status === 'packed'
        ? ui.waOrderPackedMsg
        : status === 'dispatched'
          ? ui.waOrderDispatchedMsg
          : ui.waOrderCompletedMsg;

  const lines: string[] = [
    `BS VAANI — ${ui.waStatusHeading} (${order.relayCode})`,
    `${ui.waToLabel}: ${order.counterpartyName}`,
    `${ui.orderStatusLabels[status]} — ${statusMsg}`,
    '',
  ];

  order.items.forEach((it, idx) => {
    const unitLbl = localizeReadySlipUnit(normalizeReadySlipUnit(it.unit), lang);
    lines.push(`${idx + 1}. ${it.name} — ${it.qty} ${unitLbl}`);
  });

  if (order.estimatedTotal > 0) {
    lines.push('');
    lines.push(`${ui.waTotalLabel}: ${formatINR(order.estimatedTotal)}`);
  }

  if (upiParams && upiParams.upiId) {
    lines.push('');
    lines.push(formatUpiPaymentSection(upiParams, lang));
  }

  return lines.join('\n');
}

export function buildFarmerHarvestOfferWhatsAppText(params: {
  farmerName: string;
  phone?: string | null;
  items: TradeRelayItem[];
  phiSafe?: boolean;
  locationLabel?: string;
  lang: VaaniLang;
}): string {
  const ui = getTradeRelayUiStrings(params.lang);
  const lines: string[] = [
    `BS VAANI — ${ui.waHarvestHeading}`,
    `${ui.waFromLabel}: ${params.farmerName}${params.locationLabel ? ` (${params.locationLabel})` : ''}`,
  ];
  if (params.phiSafe) {
    lines.push(`[${ui.phiSafeBadgeLabel}]`);
  }
  lines.push('');

  params.items.forEach((it, idx) => {
    const unitLbl = localizeReadySlipUnit(normalizeReadySlipUnit(it.unit), params.lang);
    const rateStr = it.rate && it.rate > 0 ? ` @ ${formatINR(it.rate)}/${unitLbl}` : '';
    lines.push(`${idx + 1}. ${it.name} — ${it.qty} ${unitLbl}${rateStr}`);
  });

  lines.push('');
  lines.push(ui.waCodeHint);
  lines.push(
    encodeFarmerHarvestCode({
      farmerName: params.farmerName,
      phone: params.phone,
      items: params.items,
      phiSafe: params.phiSafe,
    })
  );
  return lines.join('\n');
}

export function buildRetailRestockWhatsAppText(params: {
  shopName: string;
  phone?: string | null;
  items: TradeRelayItem[];
  lang: VaaniLang;
}): string {
  const ui = getTradeRelayUiStrings(params.lang);
  const lines: string[] = [
    `BS VAANI — ${ui.waRestockHeading}`,
    `${ui.waFromLabel}: ${params.shopName}`,
    '',
  ];
  params.items.forEach((it, idx) => {
    const unitLbl = localizeReadySlipUnit(normalizeReadySlipUnit(it.unit), params.lang);
    lines.push(`${idx + 1}. ${it.name} — ${it.qty} ${unitLbl}`);
  });
  lines.push('');
  lines.push(ui.waCodeHint);
  lines.push(
    encodeRetailRestockCode({
      shopName: params.shopName,
      phone: params.phone,
      items: params.items,
    })
  );
  return lines.join('\n');
}

// ============================================================================
// 4. VOICE-TO-PO PARSER (7 LANGUAGES)
// ============================================================================

export interface ParsedWholesaleVoicePo {
  matchedSupplier: WholesaleSupplier | null;
  spokenSupplierName: string | null;
  items: PurchaseOrderItem[];
}

export function parseWholesaleOrderVoiceCommand(
  rawText: string,
  suppliers: WholesaleSupplier[],
  lang: VaaniLang
): ParsedWholesaleVoicePo {
  const clean = (rawText || '').trim();
  const matchedSupplier = matchSupplierInList(suppliers, clean);

  // Try to strip "Order from <Name>" / "<Name> ಅವರಿಗೆ ... ಆರ್ಡರ್" prefix before parsing items
  let spokenSupplierName: string | null = matchedSupplier?.contactName ?? null;
  let itemText = clean;

  if (matchedSupplier) {
    const esc = matchedSupplier.contactName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    itemText = itemText.replace(new RegExp(esc, 'gi'), ' ');
    if (matchedSupplier.companyName) {
      const escCo = matchedSupplier.companyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      itemText = itemText.replace(new RegExp(escCo, 'gi'), ' ');
    }
  } else {
    const fromMatch =
      /(?:order\s+(?:from|to)|po\s+(?:for|to))\s+([A-Za-z][A-Za-z\s]{1,22}?)(?=\s+\d|\s*,|\s*$)/i.exec(
        clean
      );
    if (fromMatch) {
      spokenSupplierName = fromMatch[1].trim();
      itemText = clean.replace(fromMatch[0], ' ');
    }
  }

  // Clean command lead/tail words across all 7 languages so item parser sees clean qty+unit+crop
  itemText = itemText
    .replace(
      /\b(?:order|purchase\s+order|po|from|to|send|create|make|maadi|kalisi|bhejo|karo)\b|ಆರ್ಡರ್\s*(?:ಮಾಡಿ|ಕಳುಹಿಸಿ)|ಅವರಿಗೆ|ಗೆ|ఆర్డర్\s*(?:చేయండి|పంపండి)|కు|ஆர்டர்\s*(?:செய்|அனுப்பு)|க்கு|ഓർഡർ\s*(?:ചെയ്യുക|അയക്കുക)|ऑर्डर\s*(?:करो|करें|भेजो|भेजें)|को|से/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();

  const parsedSlip = parseReadySlipText(itemText, lang, [], 'wholesale');
  const items: PurchaseOrderItem[] = parsedSlip.items.map((it) => ({
    name: it.name,
    orderedQty: it.qty,
    unit: it.unit,
    expectedRate: it.unitPrice || 0,
  }));

  return {
    matchedSupplier,
    spokenSupplierName,
    items,
  };
}

// ============================================================================
// 5. BS VAANI VOICE ROUTING & HANDLER FOR WHOLESALER SUPPLIERS & ORDER RELAY
// ============================================================================

const WHOLESALE_SUPPLIER_RE =
  /\b(?:wholesaler?\s+suppliers?|supplier\s+book|supplier\s+contacts?|add\s+supplier|purchase\s+orders?|supplier\s+po|gate\s*check|merge\s+pending\s+orders?|incoming\s+(?:customer\s+)?orders?|order\s+inbox|retail\s+restock|bs-order|bs-restock|bs-harvest|bs-po)\b|ಪೂರೈಕೆದಾರ|ಸಪ್ಲೈಯರ್|ಆರ್ಡರ್\s*ಇನ್‌ಬಾಕ್ಸ್|ಬಾಕಿ\s*ಆರ್ಡರ್|ಗೇಟ್\s*ಚೆಕ್|సప్లయర్|ఆర్డర్\s*ఇన్‌బాక్స్|పెండింగ్\s*ఆర్డర్|சப்ளையர்|ஆர்டர்\s*இன்பாக்ஸ்|സപ്ലയർ|ഓർഡർ\s*ഇൻബോക്സ്|सप्लायर|ऑर्डर\s*इनबॉक्स|बकाया\s*ऑर्डर|परचेज़\s*ऑर्डर/i;

const VOICE_PO_RE =
  /\b(?:order\s+(?:from|to)\s+\S+\s+\d+|send\s+po\s+(?:to|for)|place\s+(?:supplier\s+)?order)\b|\d+\s*(?:bag|bags|crate|crates|kg|quintal|ಮೂಟೆ|ಕ್ರೇಟ್|ಬస్తా|மூட்டை|ചാക്ക്|बोरी|क्रेट).*(?:order|ಆರ್ಡರ್|ఆర్డర్|ஆர்டர்|ഓർഡർ|ऑर्डर)/i;

const FARMER_HARVEST_SHARE_RE =
  /\b(?:share\s+(?:my\s+)?harvest\s+(?:lot|offer)|broadcast\s+harvest|sell\s+harvest\s+to\s+wholesaler|harvest\s+offer)\b|ಕೊಯ್ಲು\s*(?:ಲಾಟ್|ಮಾಹಿತಿ)\s*ಹಂಚಿ|పంట\s*(?:ఆఫర్|లాట్)\s*షేర్|அறுவடை\s*(?:சரக்கு|ஆஃபர்)\s*பகிர்|വിളവെടുപ്പ്\s*(?:ഓഫർ|പങ്കിടുക)|फसल\s*(?:ऑफर|लॉट)\s*शेयर/i;

export function hasWholesaleOrdersSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  return (
    WHOLESALE_SUPPLIER_RE.test(combined) ||
    VOICE_PO_RE.test(combined) ||
    FARMER_HARVEST_SHARE_RE.test(combined)
  );
}

export async function handleWholesaleOrdersVaaniQuery(
  rawQuery: string,
  normalized: string,
  lang: VaaniLang,
  ledgerContext?: VaaniLedgerContext
): Promise<VaaniReply> {
  const combined = `${normalized} ${rawQuery.toLowerCase()}`;
  const ui = getTradeRelayUiStrings(lang);
  const db = ledgerContext?.db ?? null;
  const workspaceId = ledgerContext?.workspaceId ?? 'default';

  const [suppliers, pos, orders, demand] = db
    ? await Promise.all([
        listSuppliers(db, workspaceId).catch(() => []),
        listPurchaseOrders(db, workspaceId, 50).catch(() => []),
        listRelayOrders(db, workspaceId, 100).catch(() => []),
        aggregatePendingDemandItems(db, workspaceId).catch(() => []),
      ])
    : [[], [], [], []];

  // 1. Farmer Harvest Offer Broadcast
  if (FARMER_HARVEST_SHARE_RE.test(combined)) {
    const parsedSlip = parseReadySlipText(rawQuery, lang, [], 'wholesale');
    const items: TradeRelayItem[] =
      parsedSlip.items.length > 0
        ? parsedSlip.items.map((it) => ({
            name: it.name,
            qty: it.qty,
            unit: it.unit,
            ...(it.unitPrice > 0 ? { rate: it.unitPrice } : {}),
          }))
        : [{ name: localizeCropByNameOrId('tomato', lang), qty: 25, unit: 'crate', rate: 0 }];

    const waText = buildFarmerHarvestOfferWhatsAppText({
      farmerName: ui.supplierTypeLabels.farmer_fpo,
      items,
      phiSafe: true,
      lang,
    });
    const card: SuggestedTradeRelayCard = {
      tab: 'inbox',
      title: ui.farmerOfferTitle,
      badgeLabel: 'BS-HARVEST',
      summary: `${ui.farmerOfferSubtitle}`,
      whatsappText: waText,
      openFarmerBroadcast: true,
    };
    return {
      intent: 'wholesale_orders',
      text: `${ui.farmerOfferTitle}\n${waText}`,
      spokenText: `${ui.farmerOfferTitle}. ${ui.farmerOfferSubtitle}`,
      sources: [],
      trustBadge: 'local_ledger',
      suggestedTradeRelay: card,
      openWholesaleHubTab: 'inbox',
      shareText: waText,
      shareLabel: ui.farmerOfferShareBtn,
    };
  }

  // 2. Voice-to-PO Command ("Order 40 bag onion from Suresh")
  const voicePo = parseWholesaleOrderVoiceCommand(rawQuery, suppliers, lang);
  if (VOICE_PO_RE.test(combined) && voicePo.items.length > 0) {
    const targetName =
      voicePo.matchedSupplier?.contactName ||
      voicePo.spokenSupplierName ||
      ui.selectSupplierLabel;
    const itemSummary = voicePo.items
      .map(
        (it) =>
          `${it.orderedQty} ${localizeReadySlipUnit(normalizeReadySlipUnit(it.unit), lang)} ${it.name}`
      )
      .join(', ');
    const text = `${ui.createPoHeading}\n• ${ui.waToLabel}: ${targetName}\n• ${itemSummary}`;
    const card: SuggestedTradeRelayCard = {
      tab: 'pos',
      title: `${ui.createPoHeading} · ${targetName}`,
      badgeLabel: `${voicePo.items.length}`,
      summary: itemSummary,
      prefillPoText: rawQuery,
    };
    return {
      intent: 'wholesale_orders',
      text,
      spokenText: `${ui.createPoHeading}. ${targetName}: ${itemSummary}.`,
      sources: [],
      trustBadge: 'local_ledger',
      suggestedTradeRelay: card,
      openWholesaleHubTab: 'pos',
    };
  }

  // 3. Merge Pending Orders into PO
  if (/merge|ಬಾಕಿ\s*ಆರ್ಡರ್|పెండింగ్|நிலுவை|ബാക്കി|बकाया/i.test(combined) && !/inbox|ಇನ್‌ಬಾಕ್ಸ್/i.test(combined)) {
    const demandSummary =
      demand.length > 0
        ? demand
            .slice(0, 6)
            .map(
              (d) =>
                `${d.totalQty} ${localizeReadySlipUnit(normalizeReadySlipUnit(d.unit), lang)} ${d.name}`
            )
            .join(', ')
        : ui.mergeDemandEmptyToast;
    const card: SuggestedTradeRelayCard = {
      tab: 'pos',
      title: ui.mergeDemandBtn,
      badgeLabel: `${demand.length}`,
      summary: demandSummary,
    };
    return {
      intent: 'wholesale_orders',
      text: `${ui.mergeDemandBtn}\n${demandSummary}`,
      spokenText: `${ui.mergeDemandBtn}. ${demandSummary}`,
      sources: [],
      trustBadge: 'local_ledger',
      suggestedTradeRelay: card,
      openWholesaleHubTab: 'pos',
    };
  }

  // 4. Default: Open Suppliers / POs / Inbox with Live Counts
  const pendingInboxCount = orders.filter(
    (o) => o.status === 'new' || o.status === 'accepted'
  ).length;
  const activePoCount = pos.filter((p) => p.status === 'sent' || p.status === 'partial').length;
  const openTab: WholesaleHubTab =
    /inbox|incoming|customer\s+order|restock|ಇನ್‌ಬಾಕ್ಸ್|ఇన్‌బాక్స్|இன்பாக்ஸ்|ഇൻബോക്സ്|इनबॉक्स/i.test(
      combined
    )
      ? 'inbox'
      : /po|purchase|gate\s*check|ಪಿಒ|ಪರ್ಚೇಸ್|పర్చేజ్|கொள்முதல்|പർച്ചേസ്|परचेज़/i.test(
            combined
          )
        ? 'pos'
        : 'suppliers';

  const summary =
    `${ui.vaaniSummarySuppliers}: ${suppliers.length} · ` +
    `${ui.vaaniSummaryPos}: ${activePoCount} · ` +
    `${ui.vaaniSummaryInbox}: ${pendingInboxCount}`;

  const card: SuggestedTradeRelayCard = {
    tab: openTab,
    title: ui.modalTitle,
    badgeLabel: `${suppliers.length} · ${pendingInboxCount}`,
    summary,
  };

  return {
    intent: 'wholesale_orders',
    text: `${ui.modalTitle}\n${summary}`,
    spokenText: `${ui.modalTitle}. ${summary}.`,
    sources: [],
    trustBadge: 'local_ledger',
    suggestedTradeRelay: card,
    openWholesaleHubTab: openTab,
  };
}
