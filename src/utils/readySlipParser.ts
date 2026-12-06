import type { BillPricingTier } from '../db/customerBillsRepo';
import { rateForTier, type RateBookItem, type RateBookUnit } from '../db/rateBookRepo';
import type { VaaniLang } from '../vaani/types';
import {
  EXTENDED_CROP_ALIASES,
  LOCALIZED_CROPS,
  matchAnyCropInText,
} from '../vaani/vaaniI18n';
import { normalizeIndicDigits } from './billing';
import { formatINR } from './format';

export type ReadySlipUnit =
  | 'kg'
  | 'g'
  | 'crate'
  | 'bag'
  | 'quintal'
  | 'bunch'
  | 'piece'
  | 'dozen';

export interface ParsedReadySlipItem {
  cropId: string | null;
  name: string;
  canonicalEn: string;
  qty: number;
  unit: ReadySlipUnit;
  unitPrice: number;
  lineTotal: number;
  rateBookItemId: string | null;
  rateBookUnit: RateBookUnit | null;
  unitCostPrice: number | null;
}

export interface DecodedReadySlip {
  customerName: string;
  items: { name: string; qty: number; unit: ReadySlipUnit }[];
}

export interface ReadySlipParseResult {
  customerName: string | null;
  items: ParsedReadySlipItem[];
  fromOrderCode: boolean;
}

export interface ReadySlipUiStrings {
  barTitle: string;
  speakListBtn: string;
  stopListeningBtn: string;
  listeningHint: string;
  readySlipViewBtn: string;
  loadSlipBtn: string;
  overlayTitle: string;
  overlaySubtitle: string;
  packingModeLabel: string;
  readAloudBtn: string;
  stopReadingBtn: string;
  shareWhatsappBtn: string;
  copiedToast: string;
  closeBtn: string;
  checkedProgress: string;
  noItemsHint: string;
  loadModalTitle: string;
  loadModalSubtitle: string;
  loadInputPlaceholder: string;
  loadIntoBillBtn: string;
  loadEmptyError: string;
  loadedItemsToast: string;
  voiceAddedToast: string;
  voiceNoItemsToast: string;
  pricingRetailLabel: string;
  pricingWholesaleLabel: string;
  estimatedTotalLabel: string;
  ratePendingLabel: string;
  packingChecklistHeading: string;
  customerSlipHeading: string;
  orderCodeHint: string;
}

const UNIT_LABELS: Record<VaaniLang, Record<ReadySlipUnit, string>> = {
  'en-IN': {
    kg: 'kg',
    g: 'g',
    crate: 'crate',
    bag: 'bag',
    quintal: 'qtl',
    bunch: 'bunch',
    piece: 'pcs',
    dozen: 'dozen',
  },
  'kn-IN': {
    kg: 'ಕೆಜಿ',
    g: 'ಗ್ರಾಂ',
    crate: 'ಕ್ರೇಟ್',
    bag: 'ಮೂಟೆ',
    quintal: 'ಕ್ವಿಂಟಾಲ್',
    bunch: 'ಕಟ್ಟು',
    piece: 'ಪೀಸ್',
    dozen: 'ಡಜನ್',
  },
  'kn-en': {
    kg: 'kg',
    g: 'g',
    crate: 'crate',
    bag: 'moote',
    quintal: 'qtl',
    bunch: 'kattu',
    piece: 'pcs',
    dozen: 'dozen',
  },
  'te-IN': {
    kg: 'కిలో',
    g: 'గ్రా',
    crate: 'క్రేట్',
    bag: 'బస్తా',
    quintal: 'క్వింటాల్',
    bunch: 'కట్ట',
    piece: 'పీస్',
    dozen: 'డజను',
  },
  'ta-IN': {
    kg: 'கிலோ',
    g: 'கிராம்',
    crate: 'கிரேட்',
    bag: 'மூட்டை',
    quintal: 'குவிண்டால்',
    bunch: 'கட்டு',
    piece: 'பீஸ்',
    dozen: 'டஜன்',
  },
  'ml-IN': {
    kg: 'കിലോ',
    g: 'ഗ്രാം',
    crate: 'ക്രേറ്റ്',
    bag: 'ചാക്ക്',
    quintal: 'ക്വിന്റൽ',
    bunch: 'കെട്ട്',
    piece: 'എണ്ണം',
    dozen: 'ഡസൻ',
  },
  'hi-IN': {
    kg: 'किलो',
    g: 'ग्राम',
    crate: 'क्रेट',
    bag: 'बोरी',
    quintal: 'क्विंटल',
    bunch: 'गड्डी',
    piece: 'पीस',
    dozen: 'दर्जन',
  },
};

const UNIT_ALIAS_ENTRIES: { unit: ReadySlipUnit; aliases: string[] }[] = [
  {
    unit: 'quintal',
    aliases: [
      'quintals', 'quintal', 'qtls', 'qtl',
      'ಕ್ವಿಂಟಾಲ್', 'ಕ್ವಿಂಟಲ್', 'ಕ್ವಿಂ',
      'క్వింటాల్', 'క్వింటాళ్లు', 'క్విం',
      'குவிண்டால்', 'குவிம்',
      'ക്വിന്റൽ', 'ക്വിൻ',
      'क्विंटल', 'क्विंटलों', 'क्विं',
    ],
  },
  {
    unit: 'crate',
    aliases: [
      'crates', 'crate', 'boxes', 'box', 'trays', 'tray',
      'ಕ್ರೇಟ್‌ಗಳು', 'ಕ್ರೇಟ್ಗಳು', 'ಕ್ರೇಟ್', 'ಬಾಕ್ಸ್',
      'క్రేట్లు', 'క్రేట్', 'బాక్స్',
      'கிரேட்கள்', 'கிரேட்', 'பெட்டி',
      'ക്രേറ്റുകൾ', 'ക്രേറ്റ്', 'ബോക്സ്',
      'क्रेटों', 'क्रेट', 'बॉक्स', 'पेटी', 'पेटियाँ',
    ],
  },
  {
    unit: 'bag',
    aliases: [
      'gunny bags', 'gunny bag', 'bags', 'bag', 'sacks', 'sack',
      'moote', 'moothe', 'chila', 'basta', 'bori', 'katta',
      'ಮೂಟೆಗಳು', 'ಮೂಟೆ', 'ಚೀಲಗಳು', 'ಚೀಲ',
      'బస్తాలు', 'బస్తా', 'సంచులు', 'సంచి',
      'மூட்டைகள்', 'மூட்டை',
      'ചാക്കുകൾ', 'ചാക്ക്',
      'बोरियाँ', 'बोरी', 'बोरा', 'कट्टा', 'कट्टे',
    ],
  },
  {
    unit: 'bunch',
    aliases: [
      'bunches', 'bunch', 'bundles', 'bundle', 'kattu', 'gaddi',
      'ಗೊಂಚಲು', 'ಕಟ್ಟುಗಳು', 'ಕಟ್ಟು',
      'కట్టలు', 'కట్ట',
      'கட்டுகள்', 'கட்டு',
      'കെട്ടുകൾ', 'കെട്ട്',
      'गड्डियाँ', 'गड्डी', 'गट्ठर',
    ],
  },
  {
    unit: 'dozen',
    aliases: [
      'dozens', 'dozen', 'doz', 'dz', 'darjan',
      'ಡಜನ್', 'డజను', 'డజన్లు', 'டஜன்', 'ഡസൻ', 'दर्जन',
    ],
  },
  {
    unit: 'piece',
    aliases: [
      'pieces', 'piece', 'pcs', 'pc', 'nos', 'no', 'naga',
      'ಪೀಸ್', 'ನಗ', 'పీస్', 'పీసులు', 'பீஸ்', 'எണ്ണം', 'പീസ്', 'पीस', 'नग',
    ],
  },
  {
    unit: 'kg',
    aliases: [
      'kilograms', 'kilogram', 'kilos', 'kilo', 'kgs', 'kg',
      'ಕೆ.ಜಿ', 'ಕೆಜಿ', 'ಕಿಲೋ', 'ಕಿಲೋಗ್ರಾಂ',
      'కిలోలు', 'కిలో', 'కేజీ', 'కిలోగ్రాము',
      'கிலோகிராம்', 'கிலோ', 'கேஜி',
      'കിലോഗ്രാം', 'കിലോ', 'കെജി',
      'किलोग्राम', 'किलो', 'किग्रा', 'केजी',
    ],
  },
  {
    unit: 'g',
    aliases: [
      'grams', 'gram', 'gms', 'gm', 'g',
      'ಗ್ರಾಂ', 'గ్రాములు', 'గ్రాము', 'గ్రా', 'கிராம்', 'ഗ്രാം', 'ग्राम',
    ],
  },
];

// Flatten & sort longest-first so "kilograms" / "gunny bag" match before "g" / "bag"
const SORTED_UNIT_ALIASES: { alias: string; unit: ReadySlipUnit; isAscii: boolean }[] =
  UNIT_ALIAS_ENTRIES.flatMap((entry) =>
    entry.aliases.map((alias) => ({
      alias: alias.toLowerCase(),
      unit: entry.unit,
      isAscii: /^[a-z0-9.\s-]+$/.test(alias.toLowerCase()),
    }))
  ).sort((a, b) => b.alias.length - a.alias.length);

const SPOKEN_QTY_WORDS: Record<string, string> = {
  half: '0.5',
  quarter: '0.25',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  fifteen: '15',
  twenty: '20',
  twentyfive: '25',
  thirty: '30',
  forty: '40',
  fifty: '50',
  // Kannada
  'ಅರ್ಧ': '0.5',
  'ಒಂದು': '1',
  'ಎರಡು': '2',
  'ಮೂರು': '3',
  'ನಾಲ್ಕು': '4',
  'ಐದು': '5',
  'ಆರು': '6',
  'ಏಳು': '7',
  'ಎಂಟು': '8',
  'ಒಂಬತ್ತು': '9',
  'ಹತ್ತು': '10',
  'ಹದಿನೈದು': '15',
  'ಇಪ್ಪತ್ತು': '20',
  'ಮೂವತ್ತು': '30',
  'ಐವತ್ತು': '50',
  // Telugu
  'అర': '0.5',
  'ఒకటి': '1',
  'ఒక': '1',
  'రెండు': '2',
  'మూడు': '3',
  'నాలుగు': '4',
  'ఐదు': '5',
  'పది': '10',
  'ఇరవై': '20',
  // Tamil
  'அரை': '0.5',
  'ஒன்று': '1',
  'ஒரு': '1',
  'இரண்டு': '2',
  'ரெண்டு': '2',
  'மூன்று': '3',
  'நான்கு': '4',
  'ஐந்து': '5',
  'பத்து': '10',
  'இருபது': '20',
  // Malayalam
  'അര': '0.5',
  'ഒന്ന്': '1',
  'ഒരു': '1',
  'രണ്ട്': '2',
  'മൂന്ന്': '3',
  'നാല്': '4',
  'അഞ്ച്': '5',
  'പത്ത്': '10',
  'ഇരുപത്': '20',
  // Hindi
  'आधा': '0.5',
  'एक': '1',
  'दो': '2',
  'तीन': '3',
  'चार': '4',
  'पांच': '5',
  'पाँच': '5',
  'छह': '6',
  'सात': '7',
  'आठ': '8',
  'नौ': '9',
  'दस': '10',
  'पंद्रह': '15',
  'बीस': '20',
  'तीस': '30',
  'पचास': '50',
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function localizeReadySlipUnit(unit: ReadySlipUnit, lang: VaaniLang): string {
  return (UNIT_LABELS[lang] || UNIT_LABELS['en-IN'])[unit] || unit;
}

export function normalizeReadySlipUnit(raw: string | null | undefined): ReadySlipUnit {
  const clean = (raw || '').trim().toLowerCase();
  if (!clean) return 'kg';
  for (const entry of SORTED_UNIT_ALIASES) {
    if (entry.alias === clean) return entry.unit;
  }
  return 'kg';
}

export function toRateBookUnit(unit: ReadySlipUnit): RateBookUnit {
  if (unit === 'crate') return 'crate';
  if (unit === 'bunch') return 'bundle';
  if (unit === 'piece' || unit === 'dozen') return 'pcs';
  if (unit === 'bag') return 'box';
  return 'kg';
}

export function fromRateBookUnit(unit: RateBookUnit | null | undefined): ReadySlipUnit {
  if (unit === 'crate') return 'crate';
  if (unit === 'bundle') return 'bunch';
  if (unit === 'pcs') return 'piece';
  if (unit === 'box') return 'bag';
  return 'kg';
}

function replaceSpokenNumberWords(text: string): string {
  const tokens = text.split(/(\s+)/);
  return tokens
    .map((tok) => {
      const lower = tok.toLowerCase();
      return SPOKEN_QTY_WORDS[lower] ?? tok;
    })
    .join('');
}

const UNIT_PATTERN_SOURCE = SORTED_UNIT_ALIASES.map((e) => escapeRegExp(e.alias)).join('|');

function splitIntoItemClauses(rawText: string): string[] {
  const normalized = replaceSpokenNumberWords(normalizeIndicDigits(rawText))
    .replace(/[;+\n\r]+/g, ',')
    .replace(
      /(?:\s+(?:and|aur|mattu|mathe|और|ಮತ್ತು|ಮತ್ತೆ|మరియు|மற்றும்|ഒപ്പം|പിന്നെ)\s+)/gi,
      ', '
    )
    .replace(/\s*,\s*/g, ', ')
    .trim();

  if (!normalized) return [];

  const primaryParts = normalized
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  const clauses: string[] = [];
  const qtyUnitRegex = new RegExp(
    `(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN_SOURCE})(?=$|\\s|[,.;:])`,
    'gi'
  );

  for (const part of primaryParts) {
    const matches = Array.from(part.matchAll(qtyUnitRegex));
    if (matches.length <= 1) {
      clauses.push(part);
      continue;
    }

    const firstStart = matches[0].index ?? 0;
    const prefixBeforeFirst = part.slice(0, firstStart).trim();

    if (prefixBeforeFirst.length > 0) {
      // Pattern: "tomato 20 kg onion 10 kg" -> split AFTER each qty+unit
      let cursor = 0;
      for (const m of matches) {
        const endIdx = (m.index ?? 0) + m[0].length;
        const seg = part.slice(cursor, endIdx).trim();
        if (seg) clauses.push(seg);
        cursor = endIdx;
      }
      const trailing = part.slice(cursor).trim();
      if (trailing && clauses.length > 0) {
        clauses[clauses.length - 1] = `${clauses[clauses.length - 1]} ${trailing}`;
      }
    } else {
      // Pattern: "20 kg tomato 10 kg onion 5 kg beans" -> split BEFORE each qty+unit
      for (let i = 0; i < matches.length; i += 1) {
        const startIdx = matches[i].index ?? 0;
        const endIdx = i + 1 < matches.length ? (matches[i + 1].index ?? part.length) : part.length;
        const seg = part.slice(startIdx, endIdx).trim();
        if (seg) clauses.push(seg);
      }
    }
  }

  return clauses;
}

function matchRateBookItem(
  cropId: string | null,
  canonicalEn: string,
  rawName: string,
  rateBookItems: RateBookItem[]
): RateBookItem | null {
  if (rateBookItems.length === 0) return null;
  const rawLower = rawName.trim().toLowerCase();
  const enLower = canonicalEn.trim().toLowerCase();

  // 1. Direct name match
  for (const rb of rateBookItems) {
    const rbLower = rb.name.trim().toLowerCase();
    if (!rbLower) continue;
    if (rbLower === rawLower || rbLower === enLower) {
      return rb;
    }
  }

  // 2. Canonical cropId match across all 7 languages & aliases
  if (cropId) {
    const cropAliases = (EXTENDED_CROP_ALIASES[cropId] ?? []).map((a) => a.toLowerCase());
    const localizedVals = Object.values(LOCALIZED_CROPS[cropId] ?? {}).map((v) => v.toLowerCase());
    for (const rb of rateBookItems) {
      const rbLower = rb.name.trim().toLowerCase();
      const rbMatched = matchAnyCropInText(rbLower);
      if (rbMatched && rbMatched.cropId === cropId) {
        return rb;
      }
      if (
        localizedVals.some((lv) => lv === rbLower || rbLower.includes(lv)) ||
        cropAliases.some((al) => al === rbLower)
      ) {
        return rb;
      }
    }
  }

  // 3. Partial substring match
  if (rawLower.length >= 3) {
    for (const rb of rateBookItems) {
      const rbLower = rb.name.trim().toLowerCase();
      if (rbLower.includes(rawLower) || rawLower.includes(rbLower)) {
        return rb;
      }
    }
  }

  return null;
}

function computeLineTotal(
  qty: number,
  unit: ReadySlipUnit,
  rateBookItem: RateBookItem | null,
  pricingTier: BillPricingTier
): { unitPrice: number; lineTotal: number } {
  if (!rateBookItem) {
    return { unitPrice: 0, lineTotal: 0 };
  }
  const unitPrice = rateForTier(rateBookItem, pricingTier);
  if (unitPrice <= 0) {
    return { unitPrice: 0, lineTotal: 0 };
  }

  // Smart unit conversion when Rate Book item is priced per kg
  if (rateBookItem.unit === 'kg') {
    if (unit === 'g') {
      return { unitPrice, lineTotal: round2((qty / 1000) * unitPrice) };
    }
    if (unit === 'quintal') {
      return { unitPrice, lineTotal: round2(qty * 100 * unitPrice) };
    }
  }

  return { unitPrice, lineTotal: round2(qty * unitPrice) };
}

function resolveDisplayItemName(
  rawItemName: string,
  lang: VaaniLang,
  matchedCrop: { cropId: string; canonicalEn: string } | null
): { name: string; canonicalEn: string; cropId: string | null } {
  if (matchedCrop) {
    const localized =
      LOCALIZED_CROPS[matchedCrop.cropId]?.[lang] || matchedCrop.canonicalEn;
    return {
      cropId: matchedCrop.cropId,
      canonicalEn: matchedCrop.canonicalEn,
      name: localized,
    };
  }
  const clean = rawItemName
    .replace(/[-–—:•]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const formatted = /^[a-z]/.test(clean)
    ? clean
        .split(' ')
        .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
        .join(' ')
    : clean;
  return {
    cropId: null,
    canonicalEn: formatted,
    name: formatted,
  };
}

function buildParsedItem(
  rawItemName: string,
  qty: number,
  unit: ReadySlipUnit,
  lang: VaaniLang,
  rateBookItems: RateBookItem[],
  pricingTier: BillPricingTier
): ParsedReadySlipItem | null {
  const safeQty = Number.isFinite(qty) && qty > 0 ? round2(qty) : 1;
  const matchedCrop = matchAnyCropInText(rawItemName);
  const { cropId, canonicalEn, name } = resolveDisplayItemName(rawItemName, lang, matchedCrop);
  if (!name) return null;

  const matchedRb = matchRateBookItem(cropId, canonicalEn, rawItemName, rateBookItems);
  const { unitPrice, lineTotal } = computeLineTotal(safeQty, unit, matchedRb, pricingTier);

  return {
    cropId,
    name: matchedCrop ? name : (matchedRb?.name || name),
    canonicalEn,
    qty: safeQty,
    unit,
    unitPrice,
    lineTotal,
    rateBookItemId: matchedRb?.id ?? null,
    rateBookUnit: matchedRb?.unit ?? null,
    unitCostPrice: matchedRb?.costPrice ?? null,
  };
}

function parseSingleClause(
  clause: string,
  lang: VaaniLang,
  rateBookItems: RateBookItem[],
  pricingTier: BillPricingTier
): ParsedReadySlipItem | null {
  const cleanClause = clause.trim();
  if (!cleanClause) return null;

  let qty = 1;
  let unit: ReadySlipUnit = 'kg';
  let remainder = cleanClause;

  // 1. Try matching `<number> <unit>`
  const qtyUnitRe = new RegExp(
    `(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN_SOURCE})(?=$|\\s|[,.;:])`,
    'i'
  );
  const quMatch = qtyUnitRe.exec(cleanClause);
  if (quMatch) {
    qty = Number(quMatch[1]) || 1;
    unit = normalizeReadySlipUnit(quMatch[2]);
    remainder = (
      cleanClause.slice(0, quMatch.index) +
      ' ' +
      cleanClause.slice(quMatch.index + quMatch[0].length)
    ).trim();
  } else {
    // 2. Try matching bare `<number>` with default unit `kg`
    const numMatch = /(\d+(?:\.\d+)?)/.exec(cleanClause);
    if (numMatch) {
      qty = Number(numMatch[1]) || 1;
      remainder = (
        cleanClause.slice(0, numMatch.index) +
        ' ' +
        cleanClause.slice(numMatch.index + numMatch[0].length)
      ).trim();
    }
    // Check if a unit word exists separately
    for (const entry of SORTED_UNIT_ALIASES) {
      const re = entry.isAscii
        ? new RegExp(`(?:^|\\s)${escapeRegExp(entry.alias)}(?=$|\\s)`, 'i')
        : new RegExp(escapeRegExp(entry.alias), 'i');
      if (re.test(remainder)) {
        unit = entry.unit;
        remainder = remainder.replace(re, ' ').trim();
        break;
      }
    }
  }

  // Strip common filler words (give, want, need, of, etc.)
  remainder = remainder
    .replace(
      /\b(?:give|me|want|need|please|pls|add|pack|order|of|fresh|kodi|beku|chahiye|dena|kavali|vendum|venam)\b/gi,
      ' '
    )
    .replace(/(?:ಕೊಡಿ|ಬೇಕು|ಕಳುಹಿಸಿ|కావాలి|ఇవ్వండి|வேண்டும்|கொடு|വേണം|തരൂ|चाहिए|दो|देना)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!remainder) return null;
  return buildParsedItem(remainder, qty, unit, lang, rateBookItems, pricingTier);
}

/**
 * Encodes a customer pre-order into a compact 1-line WhatsApp transfer code:
 * `BS-ORDER|<Customer>|<Item>:<Qty>:<Unit>;...`
 */
export function encodeReadySlipCode(
  customerName: string,
  items: { name: string; canonicalEn?: string; qty: number; unit: ReadySlipUnit | string }[]
): string {
  const safeCustomer =
    (customerName || '')
      .replace(/[|:;\r\n]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Customer';

  const encodedItems = items
    .filter((it) => (it.canonicalEn || it.name || '').trim().length > 0)
    .map((it) => {
      const itemLabel = (it.canonicalEn || it.name)
        .replace(/[|:;\r\n]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const safeQty = Number.isFinite(it.qty) && it.qty > 0 ? round2(it.qty) : 1;
      const safeUnit = normalizeReadySlipUnit(String(it.unit || 'kg'));
      return `${itemLabel}:${safeQty}:${safeUnit}`;
    })
    .join(';');

  return `BS-ORDER|${safeCustomer}|${encodedItems}`;
}

/**
 * Decodes a `BS-ORDER|...`, `BS-RESTOCK|...`, or `BS-HARVEST|...` line even if embedded
 * inside a longer pasted WhatsApp message (100% backward-compatible with 3-segment & 4-segment BS-ORDER).
 */
export function decodeReadySlipCode(text: string): DecodedReadySlip | null {
  if (!text) return null;

  const lineMatch = /BS-(?:ORDER|RESTOCK|HARVEST)\|([^\r\n]+)/i.exec(text);
  if (!lineMatch) return null;

  const segs = lineMatch[1].split('|').map((s) => s.trim());
  if (segs.length < 2) return null;

  const customerRaw = segs[0] || '';
  // 4-segment format: <Name>|<Phone>|<Items>(|PHI:...) vs legacy 3-segment: <Name>|<Items>
  const itemsRaw =
    segs.length >= 3 && segs[2].includes(':') ? segs[2] : segs[1];
  if (!itemsRaw) return null;

  const items: { name: string; qty: number; unit: ReadySlipUnit }[] = [];
  for (const part of itemsRaw.split(';')) {
    const seg = part.trim();
    if (!seg) continue;
    const pieces = seg.split(':');
    const name = (pieces[0] || '').trim();
    const qty = Number(pieces[1]) || 1;
    const unit = normalizeReadySlipUnit(pieces[2] || 'kg');
    if (name) {
      items.push({ name, qty: qty > 0 ? round2(qty) : 1, unit });
    }
  }

  if (items.length === 0) return null;
  return {
    customerName:
      customerRaw === 'Customer' || customerRaw === 'Retail Shop' || customerRaw === 'Farmer'
        ? ''
        : customerRaw,
    items,
  };
}

/**
 * Parses either a `BS-ORDER|...` code OR a multi-item spoken/typed shopping list
 * across all 7 languages and auto-matches every item against the SQLite Rate Book.
 */
export function parseReadySlipText(
  rawText: string,
  lang: VaaniLang,
  rateBookItems: RateBookItem[] = [],
  pricingTier: BillPricingTier = 'retail'
): ReadySlipParseResult {
  const decoded = decodeReadySlipCode(rawText);
  if (decoded) {
    const items = decoded.items
      .map((it) => buildParsedItem(it.name, it.qty, it.unit, lang, rateBookItems, pricingTier))
      .filter((x): x is ParsedReadySlipItem => x !== null);
    return {
      customerName: decoded.customerName || null,
      items,
      fromOrderCode: true,
    };
  }

  const clauses = splitIntoItemClauses(rawText);
  const items: ParsedReadySlipItem[] = [];
  for (const clause of clauses) {
    const parsed = parseSingleClause(clause, lang, rateBookItems, pricingTier);
    if (parsed) items.push(parsed);
  }

  return {
    customerName: null,
    items,
    fromOrderCode: false,
  };
}

export const READY_SLIP_UI: Record<VaaniLang, ReadySlipUiStrings> = {
  'en-IN': {
    barTitle: 'Voice Ready-Slip',
    speakListBtn: 'Speak Full List',
    stopListeningBtn: 'Stop Listening',
    listeningHint: 'Speak all items in one breath (e.g. 20 kg tomato, 10 kg onion)…',
    readySlipViewBtn: 'Ready-Slip View',
    loadSlipBtn: 'Load Customer Slip',
    overlayTitle: 'Customer Ready-Slip',
    overlaySubtitle: 'Tap items to tick at the counter, read aloud, or share on WhatsApp.',
    packingModeLabel: 'Packing Slip (No Prices)',
    readAloudBtn: 'Read Aloud at Counter',
    stopReadingBtn: 'Stop Reading',
    shareWhatsappBtn: 'Share Ready-Slip (BS-ORDER)',
    copiedToast: 'Ready-Slip copied for WhatsApp sharing.',
    closeBtn: 'Done',
    checkedProgress: '{done} / {total} packed',
    noItemsHint: 'Add or speak items first to preview the Ready-Slip.',
    loadModalTitle: 'Load Customer Slip (Wholesaler Mode)',
    loadModalSubtitle: 'Paste a customer’s BS-ORDER WhatsApp slip or type/paste any item list.',
    loadInputPlaceholder: 'Paste BS-ORDER|Ramesh|Tomato:20:kg;Onion:10:kg or "20 kg tomato, 10 kg onion"',
    loadIntoBillBtn: 'Load into Bill',
    loadEmptyError: 'Could not detect any items. Try "20 kg tomato, 10 kg onion" or a BS-ORDER code.',
    loadedItemsToast: 'Loaded {count} items into Quick Bill.',
    voiceAddedToast: 'Added {count} items from Voice Ready-Slip.',
    voiceNoItemsToast: 'Could not catch item names. Speak quantity, unit and item clearly.',
    pricingRetailLabel: 'Retail',
    pricingWholesaleLabel: 'Wholesale',
    estimatedTotalLabel: 'Est. Total',
    ratePendingLabel: 'Edit rate',
    packingChecklistHeading: 'PACKING / COUNTER CHECKLIST',
    customerSlipHeading: 'CUSTOMER READY-SLIP',
    orderCodeHint: 'Wholesaler 1-Tap Import Code:',
  },
  'kn-IN': {
    barTitle: 'ವಾಯ್ಸ್ ರೆಡಿ-ಸ್ಲಿಪ್',
    speakListBtn: 'ಪೂರ್ತಿ ಪಟ್ಟಿ ಹೇಳಿ',
    stopListeningBtn: 'ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ',
    listeningHint: 'ಒಂದೇ ಉಸಿರಿನಲ್ಲಿ ಪಟ್ಟಿ ಹೇಳಿ (ಉದಾ. 20 ಕೆಜಿ ಟೊಮೆಟೊ, 10 ಕೆಜಿ ಈರುಳ್ಳಿ)…',
    readySlipViewBtn: 'ರೆಡಿ-ಸ್ಲಿಪ್ ನೋಡಿ',
    loadSlipBtn: 'ಗ್ರಾಹಕರ ಸ್ಲಿಪ್ ಲೋಡ್',
    overlayTitle: 'ಗ್ರಾಹಕರ ರೆಡಿ-ಸ್ಲಿಪ್',
    overlaySubtitle: 'ಕೌಂಟರ್‌ನಲ್ಲಿ ಟಿಕ್ ಮಾಡಿ, ಜೋರಾಗಿ ಕೇಳಿ ಅಥವಾ ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಹಂಚಿ.',
    packingModeLabel: 'ಪ್ಯಾಕಿಂಗ್ ಸ್ಲಿಪ್ (ದರವಿಲ್ಲದೆ)',
    readAloudBtn: 'ಕೌಂಟರ್‌ನಲ್ಲಿ ಓದಿ ಕೇಳಿಸಿ',
    stopReadingBtn: 'ಓದುವುದನ್ನು ನಿಲ್ಲಿಸಿ',
    shareWhatsappBtn: 'ವಾಟ್ಸಾಪ್ ರೆಡಿ-ಸ್ಲಿಪ್ (BS-ORDER)',
    copiedToast: 'ವಾಟ್ಸಾಪ್‌ಗೆ ಹಂಚಲು ರೆಡಿ-ಸ್ಲಿಪ್ ನಕಲಿಸಲಾಗಿದೆ.',
    closeBtn: 'ಮುಗಿಸಿ',
    checkedProgress: '{done} / {total} ಪ್ಯಾಕ್ ಆಗಿದೆ',
    noItemsHint: 'ರೆಡಿ-ಸ್ಲಿಪ್ ನೋಡಲು ಮೊದಲು ವಸ್ತುಗಳನ್ನು ಸೇರಿಸಿ ಅಥವಾ ಮಾತನಾಡಿ.',
    loadModalTitle: 'ಗ್ರಾಹಕರ ಸ್ಲಿಪ್ ಲೋಡ್ ಮಾಡಿ (ಹೋಲ್‌ಸೇಲ್ ಮೋಡ್)',
    loadModalSubtitle: 'ಗ್ರಾಹಕರ BS-ORDER ವಾಟ್ಸಾಪ್ ಸಂದೇಶ ಅಥವಾ ಪಟ್ಟಿಯನ್ನು ಇಲ್ಲಿ ಪೇಸ್ಟ್ ಮಾಡಿ.',
    loadInputPlaceholder: 'BS-ORDER|Ramesh|Tomato:20:kg;Onion:10:kg ಅಥವಾ "20 ಕೆಜಿ ಟೊಮೆಟೊ, 10 ಕೆಜಿ ಈರುಳ್ಳಿ"',
    loadIntoBillBtn: 'ಬಿಲ್‌ಗೆ ಲೋಡ್ ಮಾಡಿ',
    loadEmptyError: 'ಯಾವುದೇ ವಸ್ತು ಪತ್ತೆಯಾಗಲಿಲ್ಲ. "20 ಕೆಜಿ ಟೊಮೆಟೊ, 10 ಕೆಜಿ ಈರುಳ್ಳಿ" ಅಥವಾ BS-ORDER ಕೋಡ್ ಹಾಕಿ.',
    loadedItemsToast: '{count} ವಸ್ತುಗಳನ್ನು ಬಿಲ್‌ಗೆ ಲೋಡ್ ಮಾಡಲಾಗಿದೆ.',
    voiceAddedToast: 'ವಾಯ್ಸ್ ರೆಡಿ-ಸ್ಲಿಪ್‌ನಿಂದ {count} ವಸ್ತುಗಳನ್ನು ಸೇರಿಸಲಾಗಿದೆ.',
    voiceNoItemsToast: 'ವಸ್ತುಗಳ ಹೆಸರು ಸ್ಪಷ್ಟವಾಗಲಿಲ್ಲ. ಪ್ರಮಾಣ ಮತ್ತು ಹೆಸರು ಸ್ಪಷ್ಟವಾಗಿ ಹೇಳಿ.',
    pricingRetailLabel: 'ಚಿಲ್ಲರೆ',
    pricingWholesaleLabel: 'ಹೋಲ್‌ಸೇಲ್',
    estimatedTotalLabel: 'ಅಂದಾಜು ಒಟ್ಟು',
    ratePendingLabel: 'ದರ ನಮೂದಿಸಿ',
    packingChecklistHeading: 'ಪ್ಯಾಕಿಂಗ್ / ಕೌಂಟರ್ ಪಟ್ಟಿ',
    customerSlipHeading: 'ಗ್ರಾಹಕರ ರೆಡಿ-ಸ್ಲಿಪ್',
    orderCodeHint: 'ಹೋಲ್‌ಸೇಲ್ 1-ಟ್ಯಾಪ್ ಇಂಪೋರ್ಟ್ ಕೋಡ್:',
  },
  'kn-en': {
    barTitle: 'Voice Ready-Slip',
    speakListBtn: 'Full List Heli',
    stopListeningBtn: 'Stop Listening',
    listeningHint: 'Onde usirinalli full list heli (e.g. 20 kg tomato, 10 kg onion)…',
    readySlipViewBtn: 'Ready-Slip View',
    loadSlipBtn: 'Customer Slip Load',
    overlayTitle: 'Customer Ready-Slip',
    overlaySubtitle: 'Counter nalli tick maadi, joragi kelisi athava WhatsApp nalli share maadi.',
    packingModeLabel: 'Packing Slip (Rate Illade)',
    readAloudBtn: 'Counter nalli Odi Kelisi',
    stopReadingBtn: 'Stop Reading',
    shareWhatsappBtn: 'WhatsApp Ready-Slip (BS-ORDER)',
    copiedToast: 'WhatsApp ge Ready-Slip copy aagide.',
    closeBtn: 'Done',
    checkedProgress: '{done} / {total} packed',
    noItemsHint: 'Ready-Slip nodakke modalu items add athava speak maadi.',
    loadModalTitle: 'Load Customer Slip (Wholesaler Mode)',
    loadModalSubtitle: 'Customer kottiruva BS-ORDER WhatsApp message athava plain list paste maadi.',
    loadInputPlaceholder: 'Paste BS-ORDER|Ramesh|Tomato:20:kg;Onion:10:kg athava "20 kg tomato, 10 kg onion"',
    loadIntoBillBtn: 'Bill ge Load Maadi',
    loadEmptyError: 'Yavude item sigalilla. "20 kg tomato, 10 kg onion" athava BS-ORDER code haaki.',
    loadedItemsToast: '{count} items Quick Bill ge load aagide.',
    voiceAddedToast: 'Voice Ready-Slip inda {count} items add aagide.',
    voiceNoItemsToast: 'Item hesaru spastavagilla. Quantity mattu item clear aagi heli.',
    pricingRetailLabel: 'Retail',
    pricingWholesaleLabel: 'Wholesale',
    estimatedTotalLabel: 'Est. Total',
    ratePendingLabel: 'Rate haaki',
    packingChecklistHeading: 'PACKING / COUNTER CHECKLIST',
    customerSlipHeading: 'CUSTOMER READY-SLIP',
    orderCodeHint: 'Wholesaler 1-Tap Import Code:',
  },
  'te-IN': {
    barTitle: 'వాయిస్ రెడీ-స్లిప్',
    speakListBtn: 'పూర్తి జాబితా చెప్పండి',
    stopListeningBtn: 'వినడం ఆపు',
    listeningHint: 'ఒకేసారి అన్ని వస్తువులు చెప్పండి (ఉదా. 20 కిలో టమాటా, 10 కిలో ఉల్లిపాయ)…',
    readySlipViewBtn: 'రెడీ-స్లిప్ వ్యూ',
    loadSlipBtn: 'కస్టమర్ స్లిప్ లోడ్',
    overlayTitle: 'కస్టమర్ రెడీ-స్లిప్',
    overlaySubtitle: 'కౌంటర్ వద్ద టిక్ చేయండి, గట్టిగా వినిపించండి లేదా వాట్సాప్‌లో షేర్ చేయండి.',
    packingModeLabel: 'ప్యాకింగ్ స్లిప్ (ధరలు లేకుండా)',
    readAloudBtn: 'కౌంటర్ వద్ద చదివి వినిపించు',
    stopReadingBtn: 'చదవడం ఆపు',
    shareWhatsappBtn: 'వాట్సాప్ రెడీ-స్లిప్ (BS-ORDER)',
    copiedToast: 'వాట్సాప్ కోసం రెడీ-స్లిప్ కాపీ చేయబడింది.',
    closeBtn: 'పూర్తయింది',
    checkedProgress: '{done} / {total} ప్యాక్ అయ్యాయి',
    noItemsHint: 'రెడీ-స్లిప్ చూడటానికి ముందుగా వస్తువులు జోడించండి లేదా చెప్పండి.',
    loadModalTitle: 'కస్టమర్ స్లిప్ లోడ్ (హోల్‌సేల్ మోడ్)',
    loadModalSubtitle: 'కస్టమర్ పంపిన BS-ORDER వాట్సాప్ మెసేజ్ లేదా జాబితాను పేస్ట్ చేయండి.',
    loadInputPlaceholder: 'BS-ORDER|Ramesh|Tomato:20:kg;Onion:10:kg లేదా "20 కిలో టమాటా, 10 కిలో ఉల్లిపాయ"',
    loadIntoBillBtn: 'బిల్‌లో లోడ్ చేయండి',
    loadEmptyError: 'వస్తువులు గుర్తించబడలేదు. "20 కిలో టమాటా, 10 కిలో ఉల్లిపాయ" లేదా BS-ORDER కోడ్ ఇవ్వండి.',
    loadedItemsToast: '{count} వస్తువులు బిల్‌లో లోడ్ అయ్యాయి.',
    voiceAddedToast: 'వాయిస్ రెడీ-స్లిప్ నుండి {count} వస్తువులు జోడించబడ్డాయి.',
    voiceNoItemsToast: 'వస్తువుల పేర్లు స్పష్టంగా వినిపించలేదు. పరిమాణం, పేరు స్పష్టంగా చెప్పండి.',
    pricingRetailLabel: 'రిటైల్',
    pricingWholesaleLabel: 'హోల్‌సేల్',
    estimatedTotalLabel: 'అంచనా మొత్తం',
    ratePendingLabel: 'ధర నమోదు',
    packingChecklistHeading: 'ప్యాకింగ్ / కౌంటర్ చెక్‌లిస్ట్',
    customerSlipHeading: 'కస్టమర్ రెడీ-స్లిప్',
    orderCodeHint: 'హోల్‌సేల్ 1-ట్యాప్ ఇంపోర్ట్ కోడ్:',
  },
  'ta-IN': {
    barTitle: 'குரல் ரெடி-ஸ்லிப்',
    speakListBtn: 'முழு பட்டியல் பேசு',
    stopListeningBtn: 'கேட்பதை நிறுத்து',
    listeningHint: 'அனைத்து பொருட்களையும் ஒரே மூச்சில் பேசுங்கள் (எ.கா. 20 கிலோ தக்காளி, 10 கிலோ வெங்காயம்)…',
    readySlipViewBtn: 'ரெடி-ஸ்லிப் பார்வை',
    loadSlipBtn: 'வாடிக்கையாளர் சீட்டு ஏற்று',
    overlayTitle: 'வாடிக்கையாளர் ரெடி-ஸ்லிப்',
    overlaySubtitle: 'கவுண்டரில் டிக் செய்யவும், சத்தமாக படிக்கவும் அல்லது வாட்ஸ்அப்பில் பகிரவும்.',
    packingModeLabel: 'பேக்கிங் சீட்டு (விலை இன்றி)',
    readAloudBtn: 'கவுண்டரில் சத்தமாக படி',
    stopReadingBtn: 'படிப்பதை நிறுத்து',
    shareWhatsappBtn: 'வாட்ஸ்அப் ரெடி-ஸ்லிப் (BS-ORDER)',
    copiedToast: 'வாட்ஸ்அப் பகிர்விற்கு ரெடி-ஸ்லிப் நகலெடுக்கப்பட்டது.',
    closeBtn: 'முடிந்தது',
    checkedProgress: '{done} / {total} பேக் செய்யப்பட்டது',
    noItemsHint: 'ரெடி-ஸ்லிப் பார்க்க முதலில் பொருட்களை சேர்க்கவும் அல்லது பேசவும்.',
    loadModalTitle: 'வாடிக்கையாளர் சீட்டு ஏற்று (மொத்த விற்பனை)',
    loadModalSubtitle: 'வாடிக்கையாளரின் BS-ORDER வாட்ஸ்அப் செய்தி அல்லது பட்டியலை ஒட்டவும்.',
    loadInputPlaceholder: 'BS-ORDER|Ramesh|Tomato:20:kg;Onion:10:kg அல்லது "20 கிலோ தக்காளி, 10 கிலோ வெங்காயம்"',
    loadIntoBillBtn: 'பில்லில் ஏற்று',
    loadEmptyError: 'பொருட்கள் எதுவும் கண்டறியப்படவில்லை. "20 கிலோ தக்காளி, 10 கிலோ வெங்காயம்" அல்லது BS-ORDER குறியீட்டை இடவும்.',
    loadedItemsToast: '{count} பொருட்கள் பில்லில் ஏற்றப்பட்டன.',
    voiceAddedToast: 'குரல் ரெடி-ஸ்லிப்பில் இருந்து {count} பொருட்கள் சேர்க்கப்பட்டன.',
    voiceNoItemsToast: 'பொருள் பெயர்கள் தெளிவாகக் கேட்கவில்லை. அளவும் பெயரும் தெளிவாகப் பேசுங்கள்.',
    pricingRetailLabel: 'சில்லறை',
    pricingWholesaleLabel: 'மொத்த விலை',
    estimatedTotalLabel: 'மதிப்பிடப்பட்ட மொத்தம்',
    ratePendingLabel: 'விலை இடு',
    packingChecklistHeading: 'பேக்கிங் / கவுண்டர் பட்டியல்',
    customerSlipHeading: 'வாடிக்கையாளர் ரெடி-ஸ்லிப்',
    orderCodeHint: 'மொத்த விற்பனை 1-டேப் இறக்குமதி குறியீடு:',
  },
  'ml-IN': {
    barTitle: 'വോയ്സ് റെഡി-സ്ലിപ്പ്',
    speakListBtn: 'മുഴുവൻ ലിസ്റ്റ് പറയുക',
    stopListeningBtn: 'കേൾക്കുന്നത് നിർത്തുക',
    listeningHint: 'എല്ലാ ഇനങ്ങളും ഒറ്റയടിക്ക് പറയുക (ഉദാ. 20 കിലോ തക്കാളി, 10 കിലോ സവാള)…',
    readySlipViewBtn: 'റെഡി-സ്ലിപ്പ് കാണുക',
    loadSlipBtn: 'കസ്റ്റമർ സ്ലിപ്പ് ലോഡ്',
    overlayTitle: 'കസ്റ്റമർ റെഡി-സ്ലിപ്പ്',
    overlaySubtitle: 'കൗണ്ടറിൽ ടിക് ചെയ്യുക, ഉറക്കെ വായിപ്പിക്കുക അല്ലെങ്കിൽ വാട്ട്‌സ്ആപ്പിൽ പങ്കിടുക.',
    packingModeLabel: 'പാക്കിംഗ് സ്ലിപ്പ് (വില ഇല്ലാതെ)',
    readAloudBtn: 'കൗണ്ടറിൽ ഉറക്കെ വായിക്കുക',
    stopReadingBtn: 'വായന നിർത്തുക',
    shareWhatsappBtn: 'വാട്ട്‌സ്ആപ്പ് റെഡി-സ്ലിപ്പ് (BS-ORDER)',
    copiedToast: 'വാട്ട്‌സ്ആപ്പിൽ പങ്കിടാൻ റെഡി-സ്ലിപ്പ് പകർത്തി.',
    closeBtn: 'പൂർത്തിയായി',
    checkedProgress: '{done} / {total} പാക്ക് ചെയ്തു',
    noItemsHint: 'റെഡി-സ്ലിപ്പ് കാണാൻ ആദ്യം ഇനങ്ങൾ ചേർക്കുകയോ പറയുകയോ ചെയ്യുക.',
    loadModalTitle: 'കസ്റ്റമർ സ്ലിപ്പ് ലോഡ് (ഹോൾസെയിൽ മോഡ്)',
    loadModalSubtitle: 'ഉപഭോക്താവിന്റെ BS-ORDER വാട്ട്‌സ്ആപ്പ് സന്ദേശമോ ലിസ്റ്റോ ഇവിടെ പേസ്റ്റ് ചെയ്യുക.',
    loadInputPlaceholder: 'BS-ORDER|Ramesh|Tomato:20:kg;Onion:10:kg അല്ലെങ്കിൽ "20 കിലോ തക്കാളി, 10 കിലോ സവാള"',
    loadIntoBillBtn: 'ബില്ലിൽ ലോഡ് ചെയ്യുക',
    loadEmptyError: 'ഇനങ്ങൾ കണ്ടെത്താനായില്ല. "20 കിലോ തക്കാളി, 10 കിലോ സവാള" അല്ലെങ്കിൽ BS-ORDER കോഡ് നൽകുക.',
    loadedItemsToast: '{count} ഇനങ്ങൾ ബില്ലിൽ ലോഡ് ചെയ്തു.',
    voiceAddedToast: 'വോയ്സ് റെഡി-സ്ലിപ്പിൽ നിന്ന് {count} ഇനങ്ങൾ ചേർത്തു.',
    voiceNoItemsToast: 'ഇനങ്ങളുടെ പേരുകൾ വ്യക്തമായില്ല. അളവും പേരും വ്യക്തമായി പറയുക.',
    pricingRetailLabel: 'റീട്ടെയിൽ',
    pricingWholesaleLabel: 'ഹോൾസെയിൽ',
    estimatedTotalLabel: 'ഏകദേശ ആകെ',
    ratePendingLabel: 'നിരക്ക് നൽകുക',
    packingChecklistHeading: 'പാക്കിംഗ് / കൗണ്ടർ ചെക്ക്‌ലിസ്റ്റ്',
    customerSlipHeading: 'കസ്റ്റമർ റെഡി-സ്ലിപ്പ്',
    orderCodeHint: 'ഹോൾസെയിൽ 1-ടാപ്പ് ഇംപോർട്ട് കോഡ്:',
  },
  'hi-IN': {
    barTitle: 'वॉइस रेडी-स्लिप',
    speakListBtn: 'पूरी लिस्ट बोलें',
    stopListeningBtn: 'सुनना रोकें',
    listeningHint: 'एक साँस में पूरी लिस्ट बोलें (उदा. 15 किलो आलू, 10 किलो प्याज, 5 किलो मिर्च)…',
    readySlipViewBtn: 'रेडी-स्लिप व्यू',
    loadSlipBtn: 'ग्राहक स्लिप लोड',
    overlayTitle: 'ग्राहक रेडी-स्लिप',
    overlaySubtitle: 'काउंटर पर टिक करें, ज़ोर से सुनें या व्हाट्सएप पर भेजें।',
    packingModeLabel: 'पैकिंग स्लिप (बिना दाम)',
    readAloudBtn: 'काउंटर पर ज़ोर से पढ़ें',
    stopReadingBtn: 'पढ़ना रोकें',
    shareWhatsappBtn: 'व्हाट्सएप रेडी-स्लिप (BS-ORDER)',
    copiedToast: 'व्हाट्सएप शेयर के लिए रेडी-स्लिप कॉपी हो गई।',
    closeBtn: 'पूर्ण',
    checkedProgress: '{done} / {total} पैक हुए',
    noItemsHint: 'रेडी-स्लिप देखने के लिए पहले आइटम जोड़ें या बोलें।',
    loadModalTitle: 'ग्राहक स्लिप लोड करें (होलसेल मोड)',
    loadModalSubtitle: 'ग्राहक का BS-ORDER व्हाट्सएप संदेश या आइटम लिस्ट यहाँ पेस्ट करें।',
    loadInputPlaceholder: 'BS-ORDER|Ramesh|Tomato:20:kg;Onion:10:kg या "15 किलो आलू, 10 किलो प्याज"',
    loadIntoBillBtn: 'बिल में लोड करें',
    loadEmptyError: 'कोई आइटम नहीं मिला। "15 किलो आलू, 10 किलो प्याज" या BS-ORDER कोड डालें।',
    loadedItemsToast: '{count} आइटम बिल में लोड हो गए।',
    voiceAddedToast: 'वॉइस रेडी-स्लिप से {count} आइटम जुड़ गए।',
    voiceNoItemsToast: 'आइटम के नाम स्पष्ट नहीं सुने गए। मात्रा और नाम स्पष्ट बोलें।',
    pricingRetailLabel: 'रिटेल',
    pricingWholesaleLabel: 'होलसेल',
    estimatedTotalLabel: 'अनुमानित कुल',
    ratePendingLabel: 'रेट डालें',
    packingChecklistHeading: 'पैकिंग / काउंटर चेकलिस्ट',
    customerSlipHeading: 'ग्राहक रेडी-स्लिप',
    orderCodeHint: 'होलसेल 1-टैप इम्पोर्ट कोड:',
  },
};

export function getReadySlipUiStrings(lang: VaaniLang): ReadySlipUiStrings {
  return READY_SLIP_UI[lang] || READY_SLIP_UI['en-IN'];
}

/**
 * Builds a clean, numbered localized WhatsApp Ready-Slip in the active language,
 * supporting both Customer Ready-Slip (with estimated prices) and Packing / Counter
 * Checklist (without prices), plus the 1-line `BS-ORDER|...` code.
 */
export function buildReadySlipWhatsAppText(
  customerName: string,
  items: ParsedReadySlipItem[],
  pricingMode: BillPricingTier,
  includePrices: boolean,
  lang: VaaniLang
): string {
  const ui = getReadySlipUiStrings(lang);
  const heading = includePrices ? ui.customerSlipHeading : ui.packingChecklistHeading;
  const tierLabel =
    pricingMode === 'wholesale' ? ui.pricingWholesaleLabel : ui.pricingRetailLabel;

  const lines: string[] = [
    `BS VAANI — ${heading} (${tierLabel})`,
  ];
  if (customerName.trim()) {
    lines.push(customerName.trim());
  }
  lines.push('');

  let grandTotal = 0;
  items.forEach((item, idx) => {
    const unitLbl = localizeReadySlipUnit(item.unit, lang);
    if (includePrices && item.lineTotal > 0) {
      grandTotal += item.lineTotal;
      lines.push(`${idx + 1}. ${item.name} — ${item.qty} ${unitLbl} (${formatINR(item.lineTotal)})`);
    } else {
      lines.push(`${idx + 1}. ${item.name} — ${item.qty} ${unitLbl}`);
    }
  });

  if (includePrices && grandTotal > 0) {
    lines.push('');
    lines.push(`${ui.estimatedTotalLabel}: ${formatINR(round2(grandTotal))}`);
  }

  const code = encodeReadySlipCode(customerName, items);
  lines.push('');
  lines.push(ui.orderCodeHint);
  lines.push(code);

  return lines.join('\n');
}

/**
 * Builds a clear counter-friendly speech string for `formatTextForSpeech` + `speakText`.
 */
export function buildReadySlipSpeechText(
  customerName: string,
  items: ParsedReadySlipItem[],
  includePrices: boolean,
  lang: VaaniLang
): string {
  const ui = getReadySlipUiStrings(lang);
  const parts: string[] = [];
  if (customerName.trim()) {
    parts.push(`${customerName.trim()}.`);
  }
  let total = 0;
  items.forEach((item, idx) => {
    const unitLbl = localizeReadySlipUnit(item.unit, lang);
    if (includePrices && item.lineTotal > 0) {
      total += item.lineTotal;
      parts.push(`${idx + 1}. ${item.qty} ${unitLbl} ${item.name}, ₹${item.lineTotal}.`);
    } else {
      parts.push(`${idx + 1}. ${item.qty} ${unitLbl} ${item.name}.`);
    }
  });
  if (includePrices && total > 0) {
    parts.push(`${ui.estimatedTotalLabel}: ₹${round2(total)}.`);
  }
  return parts.join(' ');
}
