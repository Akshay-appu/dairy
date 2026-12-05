import * as SQLite from 'expo-sqlite';
import { createCustomerBill } from '../db/customerBillsRepo';
import { creditCustomerWallet, listCustomerWallets } from '../db/customerWalletsRepo';
import { addFinanceEntry } from '../db/financeRepo';
import { formatINR, todayDateString } from '../utils/format';
import {
  formatUpiPaymentSection,
  getCachedUpiSettings,
  type UpiSettings,
} from '../services/upiService';
import { SuggestedKhataEntry, VaaniLang, VaaniReply } from './types';

const KHATA_WITNESS_CREDIT_RE =
  /\b(credit|udhaar|udhar|udri|baaki|baki|due|witness)\b|ಉದ್ರಿ|ಬಾಕಿ|ಖಾತಾ|उधार|बाकी|खाता|கடன்|பாக்கி|అప్పు|బాకీ|കടം|ബാക്കി/i;

const KHATA_READ_QUERY_RE =
  /^(?:check|show|list|what|how\s+much|pending|total|view|tell|get|ನನ್ನ|ತೋರಿಸಿ|ಬಾಕಿ\s+ಇರುವ|కస్టమర్\s+బాకీ|வாடிக்கையாளர்\s+நிலுவை|ബാക്കി\s+ഖാത|ग्राहकों\s+का\s+बकाया)/i;

export function hasKhataWitnessSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`.trim();
  if (!KHATA_WITNESS_CREDIT_RE.test(combined)) return false;
  if (KHATA_READ_QUERY_RE.test(raw.trim()) && !/\d/.test(combined)) return false;
  // Must include a positive amount so "check pending customer khata" routes to ledger, not witness
  return /\b\d{2,7}(?:\.\d+)?\b/.test(combined.replace(/,/g, ''));
}

function cleanCustomerName(rawName: string): string {
  const cleaned = rawName
    .replace(/\b(?:add|record|witness|credit|udhaar|udhar|udri|khata|to|for|from|of|rs|rupees|on|account)\b/gi, ' ')
    .replace(/[₹,:;.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function parseKhataWitnessQuery(
  rawQuery: string,
  lang: VaaniLang,
  upiSettings?: Partial<UpiSettings> | null
): SuggestedKhataEntry | null {
  const raw = rawQuery.trim();
  if (!raw) return null;

  // Optional 10-digit phone number
  const phoneMatch = /\b(?:\+?91[\s-]?)?([6-9]\d{9})\b/.exec(raw);
  const customerPhone = phoneMatch ? phoneMatch[1] : null;
  const withoutPhone = phoneMatch ? raw.replace(phoneMatch[0], ' ') : raw;

  // Extract amount: prefer explicit ₹/Rs number, otherwise largest standalone number that isn't a tiny crate count
  const currencyMatch = /(?:₹|rs\.?\s*)(\d+(?:,\d+)*(?:\.\d+)?)/i.exec(withoutPhone);
  let amount = 0;
  let amountSpan = '';

  if (currencyMatch) {
    amount = Number(currencyMatch[1].replace(/,/g, ''));
    amountSpan = currencyMatch[0];
  } else {
    const allNums = Array.from(withoutPhone.matchAll(/\b(\d+(?:,\d+)*(?:\.\d+)?)\b/g));
    // Pick the number NOT immediately followed by crate/kg/bag/quintal, or the largest number >= 20
    let best: { val: number; span: string } | null = null;
    for (const m of allNums) {
      const val = Number(m[1].replace(/,/g, ''));
      const after = withoutPhone.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 14);
      const isQty = /^\s*(?:crates?|bags?|kgs?|kilos?|quintals?|qtls?|boxes?|dozen|ಕ್ರೇಟ್|ಕೆಜಿ|क्रेट|किलो)/i.test(
        after
      );
      if (isQty) continue;
      if (!best || val > best.val) {
        best = { val, span: m[0] };
      }
    }
    if (best) {
      amount = best.val;
      amountSpan = best.span;
    }
  }

  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) {
    return null;
  }

  // Extract customer name
  let customerName = '';
  // Pattern 1: "... to Suresh" / "... for Ramesh"
  const toNameMatch = /\b(?:to|for|customer|name)\s+([A-Za-z\u0900-\u0D7F]+(?:\s+[A-Za-z\u0900-\u0D7F]+)?)/i.exec(
    withoutPhone
  );
  if (toNameMatch) {
    customerName = cleanCustomerName(toNameMatch[1]);
  }
  // Pattern 2: Leading customer name: "Ramesh 2 crates onion 900 credit"
  if (!customerName) {
    const leadingMatch = /^([A-Za-z\u0900-\u0D7F]+(?:\s+[A-Za-z\u0900-\u0D7F]+)?)\s+(?:\d|₹|rs\.?|credit|udhaar|udri|khata)/i.exec(
      withoutPhone
    );
    if (leadingMatch) {
      customerName = cleanCustomerName(leadingMatch[1]);
    }
  }
  // Pattern 3: Name after credit/udhaar/udri: "udri 500 Raju"
  if (!customerName) {
    const trailingMatch = /(?:\d+|credit|udhaar|udri|khata)\s+([A-Za-z\u0900-\u0D7F]+)\s*$/i.exec(
      withoutPhone
    );
    if (trailingMatch) {
      customerName = cleanCustomerName(trailingMatch[1]);
    }
  }

  if (!customerName) {
    customerName = 'Customer';
  }

  // Extract concise item note (strip customer name, amount, and trigger words)
  let itemNote = withoutPhone
    .replace(amountSpan, ' ')
    .replace(new RegExp(`\\b${customerName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), ' ')
    .replace(/\b(add|record|witness|credit|udhaar|udhar|udri|khata|to|for|rs\.?|rupees?)\b/gi, ' ')
    .replace(/[₹,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!itemNote) {
    itemNote = 'Counter credit produce';
  }

  const date = todayDateString();
  const witnessSlipText = buildWhatsAppCreditSlip(
    customerName,
    amount,
    itemNote,
    date,
    lang,
    upiSettings
  );

  return {
    customerName,
    amount: Math.round(amount * 100) / 100,
    itemNote,
    date,
    customerPhone,
    witnessSlipText,
  };
}

export function buildWhatsAppCreditSlip(
  customerName: string,
  amount: number,
  itemNote: string,
  date: string,
  lang: VaaniLang,
  upiSettings?: Partial<UpiSettings> | null
): string {
  const amt = formatINR(amount);
  let baseSlip = '';
  switch (lang) {
    case 'kn-IN':
      baseSlip = `ಬಿಎಸ್ ವಾಣಿ — ಖಾತಾ ಕ್ರೆಡಿಟ್ ರಸೀದಿ\n• ಗ್ರಾಹಕ: ${customerName}\n• ವಿವರ: ${itemNote}\n• ಬಾಕಿ ಮೊತ್ತ: ${amt}\n• ದಿನಾಂಕ: ${date}\nಕೌಂಟರ್ ಸಾಕ್ಷಿಯೊಂದಿಗೆ ದಾಖಲಿಸಲಾಗಿದೆ.`;
      break;
    case 'kn-en':
      baseSlip = `BS VAANI — Khata Credit Slip\n• Customer: ${customerName}\n• Item: ${itemNote}\n• Credit Due: ${amt}\n• Date: ${date}\nRecorded with Voice Khata Witness.`;
      break;
    case 'te-IN':
      baseSlip = `బిఎస్ వాణి — ఖాతా క్రెడిట్ స్లిప్\n• కస్టమర్: ${customerName}\n• వివరాలు: ${itemNote}\n• బాకీ మొత్తం: ${amt}\n• తేదీ: ${date}\nవాయిస్ సాక్షితో నమోదు చేయబడింది.`;
      break;
    case 'ta-IN':
      baseSlip = `பிஎஸ் வாணி — கணக்கு கடன் சீட்டு\n• வாடிக்கையாளர்: ${customerName}\n• விவரம்: ${itemNote}\n• பாக்கி தொகை: ${amt}\n• தேதி: ${date}\nகுரல் சாட்சியுடன் பதிவு செய்யப்பட்டது.`;
      break;
    case 'ml-IN':
      baseSlip = `ബിഎസ് വാണി — ഖാത ക്രെഡിറ്റ് സ്ലിപ്പ്\n• ഉപഭോക്താവ്: ${customerName}\n• വിവരം: ${itemNote}\n• ബാക്കി തുക: ${amt}\n• തീയതി: ${date}\nവോയ്സ് സാക്ഷ്യത്തോടെ രേഖപ്പെടുത്തി.`;
      break;
    case 'hi-IN':
      baseSlip = `बीएस वाणी — खाता उधार पर्ची\n• ग्राहक: ${customerName}\n• विवरण: ${itemNote}\n• उधार राशि: ${amt}\n• दिनांक: ${date}\nकाउंटर वॉइस साक्षी के साथ दर्ज।`;
      break;
    default:
      baseSlip = `BS VAANI — Voice Khata Credit Slip\n• Customer: ${customerName}\n• Items: ${itemNote}\n• Credit Balance Added: ${amt}\n• Date: ${date}\nRecorded with counter voice witness confirmation.`;
      break;
  }

  const effectiveUpi = upiSettings?.upiId?.trim()
    ? upiSettings
    : getCachedUpiSettings();
  const cleanUpi = effectiveUpi?.upiId?.trim() || '';
  if (!cleanUpi || amount <= 0) {
    return baseSlip;
  }

  const notePrefix = effectiveUpi?.defaultNote?.trim();
  const note = [notePrefix, `Khata ${customerName}`].filter(Boolean).join(' - ');
  const upiSection = formatUpiPaymentSection(
    {
      upiId: cleanUpi,
      payeeName: effectiveUpi?.payeeName?.trim() || 'BS Vaani Shop',
      amount,
      note,
    },
    lang
  );

  return upiSection ? `${baseSlip}\n\n${upiSection}` : baseSlip;
}

export function buildKhataSlipWithUpi(
  entry: Pick<SuggestedKhataEntry, 'customerName' | 'amount' | 'itemNote' | 'date'>,
  lang: VaaniLang,
  upiSettings?: Partial<UpiSettings> | null
): string {
  return buildWhatsAppCreditSlip(
    entry.customerName,
    entry.amount,
    entry.itemNote,
    entry.date,
    lang,
    upiSettings
  );
}

export function buildKhataWitnessReply(
  entry: SuggestedKhataEntry,
  lang: VaaniLang,
  upiSettings?: Partial<UpiSettings> | null
): VaaniReply {
  const slipText =
    entry.witnessSlipText?.trim()
      ? entry.witnessSlipText
      : buildKhataSlipWithUpi(entry, lang, upiSettings);
  const enrichedEntry: SuggestedKhataEntry = {
    ...entry,
    witnessSlipText: slipText,
  };
  const amt = formatINR(enrichedEntry.amount);
  let text = '';

  switch (lang) {
    case 'kn-IN':
      text = `ದೃಢೀಕರಣಕ್ಕಾಗಿ ಸಾಕ್ಷಿ ದಾಖಲಾಗಿದೆ: ${enrichedEntry.customerName}, ${enrichedEntry.itemNote} ಗಾಗಿ ${amt} ಉದ್ರಿ / ಕ್ರೆಡಿಟ್. ಉಳಿಸಲು "ಹೌದು" ಎಂದು ಹೇಳಿ ಅಥವಾ ಕೆಳಗಿನ Confirm ಒತ್ತಿ.`;
      break;
    case 'kn-en':
      text = `Confirmation ge witness record aagide: ${enrichedEntry.customerName}, ${enrichedEntry.itemNote} ge ${amt} credit. Save maadakke "Yes" heli athava Confirm otti.`;
      break;
    case 'te-IN':
      text = `నిర్ధారణ కోసం సాక్షి నమోదైంది: ${enrichedEntry.customerName}, ${enrichedEntry.itemNote} కోసం ${amt} క్రెడిట్. సేవ్ చేయడానికి "అవును" అని చెప్పండి లేదా Confirm నొక్కండి.`;
      break;
    case 'ta-IN':
      text = `உறுதிப்படுத்தலுக்காக சாட்சி பதிவு செய்யப்பட்டது: ${enrichedEntry.customerName}, ${enrichedEntry.itemNote} க்கு ${amt} கடன். சேமிக்க "ஆம்" என்று சொல்லுங்கள் அல்லது Confirm அழுத்தவும்.`;
      break;
    case 'ml-IN':
      text = `സ്ഥിരീകരണത്തിനായി സാക്ഷ്യം രേഖപ്പെടുത്തി: ${enrichedEntry.customerName}, ${enrichedEntry.itemNote} എന്നതിന് ${amt} ക്രെഡിറ്റ്. സേവ് ചെയ്യാൻ "അതെ" എന്ന് പറയുക അല്ലെങ്കിൽ Confirm അമർത്തുക.`;
      break;
    case 'hi-IN':
      text = `पुष्टि के लिए काउंटर साक्षी दर्ज: ${enrichedEntry.customerName}, ${enrichedEntry.itemNote} के लिए ${amt} उधार। सेव करने के लिए "हाँ" बोलें या नीचे Confirm दबाएं।`;
      break;
    default:
      text = `Witness recorded for confirmation: ${enrichedEntry.customerName}, ${amt} credit for ${enrichedEntry.itemNote}. Say "Yes" to save or tap Confirm below.`;
      break;
  }

  return {
    intent: 'khata_witness',
    text,
    spokenText: text,
    sources: [],
    trustBadge: 'local_ledger',
    suggestedKhataEntry: enrichedEntry,
    shareText: enrichedEntry.witnessSlipText,
    shareLabel: getKhataShareLabel(lang),
    expectsFollowUp: true,
  };
}

function getKhataShareLabel(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN': return 'WhatsApp ಕ್ರೆಡಿಟ್ ಸ್ಲಿಪ್';
    case 'kn-en': return 'WhatsApp Credit Slip';
    case 'te-IN': return 'WhatsApp క్రెడిట్ స్లిప్';
    case 'ta-IN': return 'WhatsApp கடன் சீட்டு';
    case 'ml-IN': return 'WhatsApp ക്രെഡിറ്റ് സ്ലിപ്പ്';
    case 'hi-IN': return 'WhatsApp उधार पर्ची';
    default: return 'WhatsApp Credit Slip';
  }
}

/**
 * Persists a user-confirmed Voice Khata Witness credit entry into SQLite:
 * 1. Creates an official 'udhaar' pending bill in `customer_bills` so it immediately
 *    appears in Customer Khata & Vaani's live Pending Khata summary.
 * 2. If a matching customer wallet phone exists (or phone was spoken), also logs
 *    a wallet credit audit entry in `customer_wallets`.
 * 3. Falls back safely to `finance_entries` only if `customer_bills` write fails.
 */
export async function saveConfirmedKhataEntry(
  db: SQLite.SQLiteDatabase,
  entry: SuggestedKhataEntry,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<{ savedTo: 'khata_bill' | 'finance_fallback'; billCode?: string }> {
  let matchedPhone = entry.customerPhone ?? null;

  try {
    if (!matchedPhone) {
      const wallets = await listCustomerWallets(db, workspaceId);
      const found = wallets.find(
        (w) =>
          w.customerName &&
          w.customerName.trim().toLowerCase() === entry.customerName.trim().toLowerCase()
      );
      if (found) matchedPhone = found.phone;
    }

    const bill = await createCustomerBill(
      db,
      {
        customerName: entry.customerName,
        customerPhone: matchedPhone,
        items: [{ name: entry.itemNote, qty: 1, price: entry.amount }],
        totalAmount: entry.amount,
        subtotalAmount: entry.amount,
        status: 'pending',
        paymentMode: 'udhaar',
        paidAmount: 0,
        balanceDue: entry.amount,
        paymentMethod: 'cash',
      },
      workspaceId
    );

    if (matchedPhone) {
      await creditCustomerWallet(
        db,
        {
          phone: matchedPhone,
          customerName: entry.customerName,
          amount: entry.amount,
          billId: bill.id,
          note: `Voice Khata Witness: ${entry.itemNote}`,
        },
        workspaceId
      ).catch(() => {});
    }

    return { savedTo: 'khata_bill', billCode: bill.billCode };
  } catch {
    await addFinanceEntry(
      db,
      {
        type: 'income',
        amount: entry.amount,
        category: 'Customer Credit (Khata)',
        date: entry.date,
        notes: `Khata Witness: ${entry.customerName} — ${entry.itemNote}`,
      },
      ownerId,
      workspaceId
    );
    return { savedTo: 'finance_fallback' };
  }
}
