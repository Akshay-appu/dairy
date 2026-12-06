import * as SQLite from 'expo-sqlite';
import { listEntries } from '../db/activitiesRepo';
import { getCrateSummary } from '../db/crateCustodyRepo';
import {
  getDailyGallaSummary,
  listCustomerKhataSummaries,
  shiftDateYmd,
} from '../db/customerBillsRepo';
import { listCustomerWallets } from '../db/customerWalletsRepo';
import { listFinanceEntries } from '../db/financeRepo';
import { listRateBookItems } from '../db/rateBookRepo';
import { formatINR, todayDateString } from '../utils/format';
import { VaaniLang, VaaniReply, VaaniRole } from './types';
import { localizeUnitWord } from './vaaniI18n';

export interface VaaniLedgerContext {
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
  activeRole?: VaaniRole;
}

export interface VaaniSavedSnapshot {
  gallaNetSales: number;
  gallaBillsCount: number;
  khataPendingTotal: number;
  khataPendingCustomers: number;
  diaryCount: number;
  latestDiaryTitle: string | null;
  rateBookCount: number;
  weekExpensesTotal: number;
  pendingCratesCount: number;
  pendingCratesValue: number;
}

export type LedgerQueryType = 'galla' | 'khata' | 'rate_book' | 'diary_logs' | 'weekly_expenses';

export async function getVaaniSavedSnapshot(
  ctx?: VaaniLedgerContext
): Promise<VaaniSavedSnapshot> {
  const empty: VaaniSavedSnapshot = {
    gallaNetSales: 0,
    gallaBillsCount: 0,
    khataPendingTotal: 0,
    khataPendingCustomers: 0,
    diaryCount: 0,
    latestDiaryTitle: null,
    rateBookCount: 0,
    weekExpensesTotal: 0,
    pendingCratesCount: 0,
    pendingCratesValue: 0,
  };
  if (!ctx?.db) return empty;
  try {
    const today = todayDateString();
    const weekStart = shiftDateYmd(today, -6);
    const [galla, khataList, entries, rateItems, finance, crateSummary] = await Promise.all([
      getDailyGallaSummary(ctx.db, ctx.workspaceId, today),
      listCustomerKhataSummaries(ctx.db, ctx.workspaceId),
      listEntries(ctx.db, ctx.ownerId, ctx.workspaceId),
      listRateBookItems(ctx.db, ctx.workspaceId),
      listFinanceEntries(ctx.db, ctx.ownerId, ctx.workspaceId),
      getCrateSummary(ctx.db, ctx.ownerId, ctx.workspaceId).catch(() => ({
        totalPendingCount: 0,
        totalDepositAtRisk: 0,
        pendingPartiesCount: 0,
        parties: [],
      })),
    ]);
    const pending = khataList.filter((k) => k.totalBalanceDue > 0);
    const khataPendingTotal = pending.reduce((sum, k) => sum + k.totalBalanceDue, 0);
    const weekExpensesTotal = finance
      .filter((f) => f.type === 'expense' && f.date >= weekStart && f.date <= today)
      .reduce((sum, f) => sum + f.amount, 0);

    return {
      gallaNetSales: galla.netProduceSales,
      gallaBillsCount: galla.billsCount,
      khataPendingTotal,
      khataPendingCustomers: pending.length,
      diaryCount: entries.length,
      latestDiaryTitle: entries[0]?.title ?? null,
      rateBookCount: rateItems.length,
      weekExpensesTotal,
      pendingCratesCount: crateSummary.totalPendingCount,
      pendingCratesValue: crateSummary.totalDepositAtRisk,
    };
  } catch {
    return empty;
  }
}

export function detectLedgerQueryType(normalized: string, raw: string): LedgerQueryType | null {
  const combined = `${normalized} ${raw.toLowerCase()}`;

  if (/\bgalla\b|ಗಲ್ಲಾ|गल्ला|கல்லா|గల్లా|ഗല്ല|today'?s?\s+sales?|daily\s+sales?|cash\s+in\s+drawer/.test(combined)) {
    return 'galla';
  }
  if (/\bkhata\b|\budhaar\b|pending\s+balance|due\s+balance|ಖಾತಾ|ಉದ್ರಿ|खाता|उधार|பாக்கி|கணக்கு\s+பாக்கி|ఖాతా|బాకీ|ബാക്കി/.test(combined)) {
    return 'khata';
  }
  if (/\brate\s+book\b|my\s+rates?|shop\s+rates?|ದರ\s+ಪುಸ್ತಕ|रेट\s+बुक|விலை\s+புத்தகம்|రేట్\s+బుక్|റേറ്റ്\s+ബുക്ക്/.test(combined)) {
    return 'rate_book';
  }
  if (/\bdiary\b|recent\s+log|farm\s+log|my\s+activities|ಡೈರಿ|ದಾಖಲೆ|डायरी|நாட்குறிப்பு|డైరీ|ഡയറി/.test(combined)) {
    return 'diary_logs';
  }
  if (
    /(?:this\s+week|weekly|my|recent|total)\s+(?:farm\s+)?(?:expense|spending|income|finance)|ಈ\s+ವಾರದ\s+ಖರ್ಚು|इस\s+हफ्ते\s+का\s+खर्च|இந்த\s+வார\s+செலவு|ఈ\s+వారం\s+ఖర్చు|ഈ\s+ആഴ്ചയിലെ\s+ചെലവ്/.test(
      combined
    )
  ) {
    return 'weekly_expenses';
  }
  return null;
}

function dbUnavailableReply(lang: VaaniLang): VaaniReply {
  const textByLang: Record<VaaniLang, string> = {
    'en-IN':
      'Your local ledger database is not ready right now, so I cannot read live shop or farm records. Please wait a moment or open the Records / Diary tab.',
    'kn-IN':
      'ನಿಮ್ಮ ಸ್ಥಳೀಯ ಲೆಡ್ಜರ್ ಡೇಟಾಬೇಸ್ ಈಗ ಸಿದ್ಧವಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ದಾಖಲೆಗಳು ಟ್ಯಾಬ್ ತೆರೆಯಿರಿ.',
    'kn-en':
      'Nimma local ledger database eega ready illa. Swalpa samaya bittu matte try maadi athava Records/Diary tab open maadi.',
    'te-IN':
      'మీ లోకల్ లెడ్జర్ డేటాబేస్ ప్రస్తుతం సిద్ధంగా లేదు. కొద్దిసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.',
    'ta-IN':
      'உங்கள் உள்ளூர் கணக்கு தரவுத்தளம் இப்போது தயாராக இல்லை. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.',
    'ml-IN':
      'നിങ്ങളുടെ ലോക്കൽ ലെഡ്ജർ ഡാറ്റാബേസ് ഇപ്പോൾ തയ്യാറല്ല. അല്പം കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കുക.',
    'hi-IN':
      'आपका लोकल लेजर डेटाबेस अभी तैयार नहीं है। कृपया कुछ सेकंड बाद प्रयास करें या रिकॉर्ड टैब खोलें।',
  };
  const text = textByLang[lang] || textByLang['en-IN'];
  return {
    intent: 'ledger',
    text,
    spokenText: text,
    sources: [],
    trustBadge: 'local_ledger',
    isFallback: true,
  };
}

export async function queryLocalLedger(
  queryType: LedgerQueryType,
  normalizedQuery: string,
  lang: VaaniLang,
  ctx?: VaaniLedgerContext
): Promise<VaaniReply> {
  if (!ctx?.db) {
    return dbUnavailableReply(lang);
  }

  const { db, ownerId, workspaceId } = ctx;

  try {
    if (queryType === 'galla') {
      const today = todayDateString();
      const galla = await getDailyGallaSummary(db, workspaceId, today);
      let text: string;

      if (galla.billsCount === 0) {
        switch (lang) {
          case 'kn-IN':
            text = `ಇಂದಿನ ಗಲ್ಲಾ (${today}): ಇಂದು ಇನ್ನೂ ಯಾವುದೇ ಬಿಲ್ ದಾಖಲಾಗಿಲ್ಲ. ಒಟ್ಟು ಮಾರಾಟ ₹0.00.`;
            break;
          case 'kn-en':
            text = `Indina Galla (${today}): Indu innu yaavude bill enter aagilla. Ottu sale ₹0.00.`;
            break;
          case 'te-IN':
            text = `నేటి గల్లా (${today}): ఈరోజు ఇంకా ఏ బిల్లు నమోదు కాలేదు. మొత్తం అమ్మకం ₹0.00.`;
            break;
          case 'ta-IN':
            text = `இன்றைய கல்லா (${today}): இன்று இதுவரை எந்த பில்லும் பதிவு செய்யப்படவில்லை. மொத்த விற்பனை ₹0.00.`;
            break;
          case 'ml-IN':
            text = `ഇന്നത്തെ ഗല്ല (${today}): ഇന്ന് ഇതുവരെ ബില്ലുകളൊന്നും രേഖപ്പെടുത്തിയിട്ടില്ല. ആകെ വിൽപ്പന ₹0.00.`;
            break;
          case 'hi-IN':
            text = `आज का गल्ला (${today}): आज अभी तक कोई बिल दर्ज नहीं हुआ है। कुल बिक्री ₹0.00।`;
            break;
          default:
            text = `Today's Galla (${today}): No bills recorded yet today. Total sales ₹0.00.`;
        }
      } else {
        switch (lang) {
          case 'kn-IN':
            text =
              `ಇಂದಿನ ಗಲ್ಲಾ (${today} • ${galla.billsCount} ಬಿಲ್‌ಗಳು):\n` +
              `• ನಿವ್ವಳ ಮಾರಾಟ: ${formatINR(galla.netProduceSales)}\n` +
              `• ನಗದು: ${formatINR(galla.cashCollected)} | ಯುಪಿಐ: ${formatINR(galla.upiCollected)}\n` +
              `• ಗಲ್ಲಾ ನಗದು: ${formatINR(galla.expectedCashInDrawer)}\n` +
              `• ಇಂದಿನ ಉದ್ರಿ: ${formatINR(galla.newUdhaarGiven)}`;
            break;
          case 'kn-en':
            text =
              `Indina Galla (${today} • ${galla.billsCount} bills):\n` +
              `• Net Sales: ${formatINR(galla.netProduceSales)}\n` +
              `• Cash: ${formatINR(galla.cashCollected)} | UPI: ${formatINR(galla.upiCollected)}\n` +
              `• Drawer Cash: ${formatINR(galla.expectedCashInDrawer)}\n` +
              `• Indina Udhaar: ${formatINR(galla.newUdhaarGiven)}`;
            break;
          case 'te-IN':
            text =
              `నేటి గల్లా (${today} • ${galla.billsCount} బిల్లులు):\n` +
              `• నికర అమ్మకం: ${formatINR(galla.netProduceSales)}\n` +
              `• నగదు: ${formatINR(galla.cashCollected)} | యూపీఐ: ${formatINR(galla.upiCollected)}\n` +
              `• డ్రాయర్‌లో నగదు: ${formatINR(galla.expectedCashInDrawer)}\n` +
              `• నేటి బాకీ: ${formatINR(galla.newUdhaarGiven)}`;
            break;
          case 'ta-IN':
            text =
              `இன்றைய கல்லா (${today} • ${galla.billsCount} பில்கள்):\n` +
              `• நிகர விற்பனை: ${formatINR(galla.netProduceSales)}\n` +
              `• ரொக்கம்: ${formatINR(galla.cashCollected)} | யுபிஐ: ${formatINR(galla.upiCollected)}\n` +
              `• கல்லா ரொக்கம்: ${formatINR(galla.expectedCashInDrawer)}\n` +
              `• இன்றைய பாக்கி: ${formatINR(galla.newUdhaarGiven)}`;
            break;
          case 'ml-IN':
            text =
              `ഇന്നത്തെ ഗല്ല (${today} • ${galla.billsCount} ബില്ലുകൾ):\n` +
              `• ആകെ വിൽപ്പന: ${formatINR(galla.netProduceSales)}\n` +
              `• ക്യാഷ്: ${formatINR(galla.cashCollected)} | യുപിഐ: ${formatINR(galla.upiCollected)}\n` +
              `• ഡ്രോയർ ക്യാഷ്: ${formatINR(galla.expectedCashInDrawer)}\n` +
              `• ഇന്നത്തെ ബാക്കി: ${formatINR(galla.newUdhaarGiven)}`;
            break;
          case 'hi-IN':
            text =
              `आज का गल्ला (${today} • ${galla.billsCount} बिल):\n` +
              `• शुद्ध बिक्री: ${formatINR(galla.netProduceSales)}\n` +
              `• नकद: ${formatINR(galla.cashCollected)} | यूपीआई: ${formatINR(galla.upiCollected)}\n` +
              `• गल्ले में नकद: ${formatINR(galla.expectedCashInDrawer)}\n` +
              `• आज का उधार: ${formatINR(galla.newUdhaarGiven)}`;
            break;
          default:
            text =
              `Today's Galla (${today} • ${galla.billsCount} bills):\n` +
              `• Net Sales: ${formatINR(galla.netProduceSales)}\n` +
              `• Cash: ${formatINR(galla.cashCollected)} | UPI: ${formatINR(galla.upiCollected)}\n` +
              `• Expected Cash in Drawer: ${formatINR(galla.expectedCashInDrawer)}\n` +
              `• New Udhaar Given: ${formatINR(galla.newUdhaarGiven)}`;
        }
      }

      return {
        intent: 'ledger',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'local_ledger',
      };
    }

    if (queryType === 'khata') {
      const [summaries, wallets] = await Promise.all([
        listCustomerKhataSummaries(db, workspaceId),
        listCustomerWallets(db, workspaceId),
      ]);
      const pending = summaries.filter((s) => s.totalBalanceDue > 0);
      const totalDue = pending.reduce((sum, s) => sum + s.totalBalanceDue, 0);
      const walletTotal = wallets.reduce((sum, w) => sum + w.balance, 0);

      let text: string;
      if (pending.length === 0) {
        switch (lang) {
          case 'kn-IN':
            text = `ಬಾಕಿ ಖಾತಾ: ಯಾವುದೇ ಗ್ರಾಹಕರ ಬಾಕಿ ಇಲ್ಲ (₹0.00).` +
              (walletTotal > 0 ? ` ವಾಲೆಟ್ ಮುಂಗಡ: ${formatINR(walletTotal)}.` : '');
            break;
          case 'kn-en':
            text = `Pending Khata: Yaava customer baki illa (₹0.00).` +
              (walletTotal > 0 ? ` Wallet advance: ${formatINR(walletTotal)}.` : '');
            break;
          case 'te-IN':
            text = `బాకీ ఖాతా: ఏ కస్టమర్ బాకీ లేదు (₹0.00).` +
              (walletTotal > 0 ? ` వాలెట్ అడ్వాన్స్: ${formatINR(walletTotal)}.` : '');
            break;
          case 'ta-IN':
            text = `நிலுவை கணக்கு: எந்த வாடிக்கையாளருக்கும் பாக்கி இல்லை (₹0.00).` +
              (walletTotal > 0 ? ` வாலட் முன்பணம்: ${formatINR(walletTotal)}.` : '');
            break;
          case 'ml-IN':
            text = `ബാക്കി ഖാത: ഒരു ഉപഭോക്താവിനും ബാക്കിയില്ല (₹0.00).` +
              (walletTotal > 0 ? ` വാലറ്റ് അഡ്വാൻസ്: ${formatINR(walletTotal)}.` : '');
            break;
          case 'hi-IN':
            text = `बकाया खाता: किसी भी ग्राहक पर बकाया नहीं है (₹0.00)।` +
              (walletTotal > 0 ? ` ग्राहक वॉलेट एडवांस: ${formatINR(walletTotal)}।` : '');
            break;
          default:
            text = `Pending Khata: No pending customer balances (₹0.00).` +
              (walletTotal > 0 ? ` Customer wallet advance held: ${formatINR(walletTotal)}.` : '');
        }
      } else {
        const formatBills = (n: number): string => {
          switch (lang) {
            case 'kn-IN': return `${n} ${n === 1 ? 'ಬಿಲ್' : 'ಬಿಲ್‌ಗಳು'}`;
            case 'te-IN': return `${n} ${n === 1 ? 'బిల్లు' : 'బిల్లులు'}`;
            case 'ta-IN': return `${n} ${n === 1 ? 'பில்' : 'பில்கள்'}`;
            case 'ml-IN': return `${n} ${n === 1 ? 'ബിൽ' : 'ബില്ലുകൾ'}`;
            case 'hi-IN': return `${n} बिल`;
            default: return `${n} bill${n === 1 ? '' : 's'}`;
          }
        };
        const topLines = pending
          .slice(0, 5)
          .map((c) => `• ${c.customerName}: ${formatINR(c.totalBalanceDue)} (${formatBills(c.pendingBillsCount)})`)
          .join('\n');

        switch (lang) {
          case 'kn-IN':
            text = `ಒಟ್ಟು ಬಾಕಿ ಖಾತಾ: ${formatINR(totalDue)} (${pending.length} ಗ್ರಾಹಕರು)\n${topLines}`;
            break;
          case 'kn-en':
            text = `Ottu Pending Khata: ${formatINR(totalDue)} (${pending.length} customers)\n${topLines}`;
            break;
          case 'te-IN':
            text = `మొత్తం బాకీ ఖాతా: ${formatINR(totalDue)} (${pending.length} కస్టమర్లు)\n${topLines}`;
            break;
          case 'ta-IN':
            text = `மொத்த நிலுவை கணக்கு: ${formatINR(totalDue)} (${pending.length} வாடிக்கையாளர்கள்)\n${topLines}`;
            break;
          case 'ml-IN':
            text = `ആകെ ബാക്കി ഖാത: ${formatINR(totalDue)} (${pending.length} ഉപഭോക്താക്കൾ)\n${topLines}`;
            break;
          case 'hi-IN':
            text = `कुल बकाया खाता: ${formatINR(totalDue)} (${pending.length} ग्राहक)\n${topLines}`;
            break;
          default:
            text = `Total Pending Khata: ${formatINR(totalDue)} across ${pending.length} customer${pending.length === 1 ? '' : 's'}:\n${topLines}`;
        }
      }

      return {
        intent: 'ledger',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'local_ledger',
      };
    }

    if (queryType === 'rate_book') {
      const items = await listRateBookItems(db, workspaceId);
      let text: string;

      if (items.length === 0) {
        switch (lang) {
          case 'kn-IN':
            text = 'ನಿಮ್ಮ ದರ ಪುಸ್ತಕದಲ್ಲಿ ಇನ್ನೂ ಯಾವುದೇ ವಸ್ತುಗಳನ್ನು ಉಳಿಸಿಲ್ಲ. ಕ್ವಿಕ್ ಬಿಲ್ ನಲ್ಲಿ ನಿಮ್ಮ ಅಂಗಡಿ ದರಗಳನ್ನು ಸೇರಿಸಿ.';
            break;
          case 'kn-en':
            text = 'Nimma Rate Book nalli innu yaavude item save aagilla. Quick Bill nalli shop rates add maadi.';
            break;
          case 'te-IN':
            text = 'మీ రేట్ బుక్‌లో ఇంకా ఏ వస్తువు సేవ్ కాలేదు. క్విక్ బిల్‌లో మీ దుకాణం ధరలు జోడించండి.';
            break;
          case 'ta-IN':
            text = 'உங்கள் விலை புத்தகத்தில் இன்னும் எந்த பொருளும் சேமிக்கப்படவில்லை. விரைவு பில்லில் விலைகளைச் சேர்க்கவும்.';
            break;
          case 'ml-IN':
            text = 'നിങ്ങളുടെ റേറ്റ് ബുക്കിൽ ഇതുവരെ ഇനങ്ങളൊന്നും സേവ് ചെയ്തിട്ടില്ല. ക്വിക്ക് ബില്ലിൽ വിലകൾ ചേർക്കുക.';
            break;
          case 'hi-IN':
            text = 'आपकी रेट बुक में अभी कोई आइटम सेव नहीं है। क्विक बिल में अपने भाव जोड़ें।';
            break;
          default:
            text = 'Your Rate Book has no saved items yet. Add your retail and wholesale rates in Quick Bill to check them by voice.';
        }
      } else {
        const matched = items.filter((item) =>
          normalizedQuery.includes(item.name.toLowerCase())
        );
        const listToShow = matched.length > 0 ? matched : items.slice(0, 6);
        const retailWord: Record<VaaniLang, string> = {
          'en-IN': 'Retail',
          'kn-IN': 'ಚಿಲ್ಲರೆ',
          'kn-en': 'Retail',
          'te-IN': 'రిటైల్',
          'ta-IN': 'சில்லறை',
          'ml-IN': 'റീട്ടെയിൽ',
          'hi-IN': 'खुदरा',
        };
        const wholesaleWord: Record<VaaniLang, string> = {
          'en-IN': 'Wholesale',
          'kn-IN': 'ಸಗಟು',
          'kn-en': 'Wholesale',
          'te-IN': 'హోల్‌సేల్',
          'ta-IN': 'மொத்த விலை',
          'ml-IN': 'ഹോൾസെയിൽ',
          'hi-IN': 'थोक',
        };
        const lines = listToShow
          .map(
            (it) =>
              `• ${it.name} (${localizeUnitWord(it.unit, lang)}): ${retailWord[lang]} ${formatINR(it.retailPrice)} | ${wholesaleWord[lang]} ${formatINR(it.wholesalePrice)}`
          )
          .join('\n');

        switch (lang) {
          case 'kn-IN':
            text = `ನಿಮ್ಮ ದರ ಪುಸ್ತಕ (${items.length} ವಸ್ತುಗಳು):\n${lines}`;
            break;
          case 'kn-en':
            text = `Nimma Rate Book (${items.length} items):\n${lines}`;
            break;
          case 'te-IN':
            text = `మీ రేట్ బుక్ (${items.length} వస్తువులు):\n${lines}`;
            break;
          case 'ta-IN':
            text = `உங்கள் விலை புத்தகம் (${items.length} பொருட்கள்):\n${lines}`;
            break;
          case 'ml-IN':
            text = `നിങ്ങളുടെ റേറ്റ് ബുക്ക് (${items.length} ഇനങ്ങൾ):\n${lines}`;
            break;
          case 'hi-IN':
            text = `आपकी रेट बुक (${items.length} आइटम):\n${lines}`;
            break;
          default:
            text = `Your Rate Book (${items.length} saved item${items.length === 1 ? '' : 's'}):\n${lines}`;
        }
      }

      return {
        intent: 'ledger',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'local_ledger',
      };
    }

    if (queryType === 'diary_logs') {
      const entries = await listEntries(db, ownerId, workspaceId);
      let text: string;

      if (entries.length === 0) {
        switch (lang) {
          case 'kn-IN':
            text = 'ನಿಮ್ಮ ಕೃಷಿ ಡೈರಿಯಲ್ಲಿ ಇನ್ನೂ ಯಾವುದೇ ದಾಖಲೆಗಳಿಲ್ಲ. ಡೈರಿ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಮೊದಲ ಕೃಷಿ ಕೆಲಸವನ್ನು ಸೇರಿಸಿ.';
            break;
          case 'kn-en':
            text = 'Nimma Farm Diary nalli innu yaavude entry illa. Diary tab nalli modala kelasa add maadi.';
            break;
          case 'te-IN':
            text = 'మీ వ్యవసాయ డైరీలో ఇంకా ఏ నమోదు లేదు. డైరీ ట్యాబ్‌లో మీ మొదటి పనిని జోడించండి.';
            break;
          case 'ta-IN':
            text = 'உங்கள் விவசாய நாட்குறிப்பில் இன்னும் எந்தப் பதிவும் இல்லை. நாட்குறிப்பு தாவலில் உங்கள் முதல் பணியைச் சேர்க்கவும்.';
            break;
          case 'ml-IN':
            text = 'നിങ്ങളുടെ കൃഷി ഡയറിയിൽ ഇതുവരെ രേഖകളൊന്നുമില്ല. ഡയറി ടാബിൽ നിങ്ങളുടെ ആദ്യത്തെ കൃഷിപ്പണി ചേർക്കുക.';
            break;
          case 'hi-IN':
            text = 'आपकी खेत की डायरी में अभी कोई एंट्री दर्ज नहीं है। डायरी टैब में अपना पहला काम जोड़ें।';
            break;
          default:
            text = 'No farm diary logs recorded yet. Add your first activity in the Diary tab.';
        }
      } else {
        const lines = entries
          .slice(0, 5)
          .map((e) => {
            const datePart = (e.createdAt || '').slice(0, 10);
            return `• ${e.title} (${e.category}${datePart ? ` · ${datePart}` : ''})`;
          })
          .join('\n');

        switch (lang) {
          case 'kn-IN':
            text = `ನಿಮ್ಮ ಇತ್ತೀಚಿನ ಕೃಷಿ ಡೈರಿ ದಾಖಲೆಗಳು (ಒಟ್ಟು ${entries.length}):\n${lines}`;
            break;
          case 'kn-en':
            text = `Nimma recent Farm Diary logs (ottu ${entries.length}):\n${lines}`;
            break;
          case 'te-IN':
            text = `మీ ఇటీవలి వ్యవసాయ డైరీ నమోదులు (మొత్తం ${entries.length}):\n${lines}`;
            break;
          case 'ta-IN':
            text = `உங்கள் சமீபத்திய விவசாய நாட்குறிப்பு பதிவுகள் (மொத்தம் ${entries.length}):\n${lines}`;
            break;
          case 'ml-IN':
            text = `നിങ്ങളുടെ സമീപകാല കൃഷി ഡയറി രേഖകൾ (ആകെ ${entries.length}):\n${lines}`;
            break;
          case 'hi-IN':
            text = `आपकी हाल की खेत डायरी एंट्री (कुल ${entries.length}):\n${lines}`;
            break;
          default:
            text = `Your recent farm diary logs (${entries.length} total):\n${lines}`;
        }
      }

      return {
        intent: 'ledger',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'local_ledger',
      };
    }

    // weekly_expenses
    const allFinance = await listFinanceEntries(db, ownerId, workspaceId);
    const today = todayDateString();
    const weekStart = shiftDateYmd(today, -6);
    const weekItems = allFinance.filter((f) => f.date >= weekStart && f.date <= today);
    const weekExpenses = weekItems
      .filter((f) => f.type === 'expense')
      .reduce((sum, f) => sum + f.amount, 0);
    const weekIncome = weekItems
      .filter((f) => f.type === 'income')
      .reduce((sum, f) => sum + f.amount, 0);

    let text: string;
    if (weekItems.length === 0) {
      switch (lang) {
        case 'kn-IN':
          text = `ಈ ವಾರದ ಕೃಷಿ ಖರ್ಚು (${weekStart} – ${today}): ಕಳೆದ 7 ದಿನಗಳಲ್ಲಿ ಯಾವುದೇ ಖರ್ಚು ಅಥವಾ ಆದಾಯ ದಾಖಲಾಗಿಲ್ಲ (₹0.00).`;
          break;
        case 'kn-en':
          text = `Ee vaarada krishi kharchu (${weekStart} – ${today}): Kaleda 7 dinadalli yaavude kharchu athava income illa (₹0.00).`;
          break;
        case 'te-IN':
          text = `ఈ వారం వ్యవసాయ ఖర్చు (${weekStart} – ${today}): గత 7 రోజుల్లో ఏ ఖర్చు లేదా ఆదాయం నమోదు కాలేదు (₹0.00).`;
          break;
        case 'ta-IN':
          text = `இந்த வார விவசாய செலவு (${weekStart} – ${today}): கடந்த 7 நாட்களில் எந்த செலவும் வருமானமும் பதிவாகவில்லை (₹0.00).`;
          break;
        case 'ml-IN':
          text = `ഈ ആഴ്ചയിലെ കൃഷി ചെലവ് (${weekStart} – ${today}): കഴിഞ്ഞ 7 ദിവസത്തിനുള്ളിൽ ചെലവുകളൊന്നും രേഖപ്പെടുത്തിയിട്ടില്ല (₹0.00).`;
          break;
        case 'hi-IN':
          text = `इस हफ्ते का कृषि खर्च (${weekStart} – ${today}): पिछले 7 दिनों में कोई खर्च या आय दर्ज नहीं हुई है (₹0.00)।`;
          break;
        default:
          text = `This week's farm finance (${weekStart} to ${today}): No expenses or income recorded in the last 7 days (₹0.00).`;
      }
    } else {
      const catTotals = new Map<string, number>();
      for (const item of weekItems) {
        if (item.type === 'expense') {
          catTotals.set(item.category, (catTotals.get(item.category) ?? 0) + item.amount);
        }
      }
      const topCats = Array.from(catTotals.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([cat, amt]) => `${cat}: ${formatINR(amt)}`)
        .join(', ');

      switch (lang) {
        case 'kn-IN':
          text =
            `ಈ ವಾರದ ಹಣಕಾಸು (${weekStart} – ${today}):\n` +
            `• ಒಟ್ಟು ಖರ್ಚು: ${formatINR(weekExpenses)}\n` +
            `• ಒಟ್ಟು ಆದಾಯ: ${formatINR(weekIncome)}` +
            (topCats ? `\n• ಪ್ರಮುಖ ಖರ್ಚುಗಳು: ${topCats}` : '');
          break;
        case 'kn-en':
          text =
            `Ee vaarada finance (${weekStart} – ${today}):\n` +
            `• Ottu Kharchu: ${formatINR(weekExpenses)}\n` +
            `• Ottu Income: ${formatINR(weekIncome)}` +
            (topCats ? `\n• Top expenses: ${topCats}` : '');
          break;
        case 'te-IN':
          text =
            `ఈ వారం ఆర్థిక వివరాలు (${weekStart} – ${today}):\n` +
            `• మొత్తం ఖర్చు: ${formatINR(weekExpenses)}\n` +
            `• మొత్తం ఆదాయం: ${formatINR(weekIncome)}` +
            (topCats ? `\n• ప్రధాన ఖర్చులు: ${topCats}` : '');
          break;
        case 'ta-IN':
          text =
            `இந்த வார விவசாயக் கணக்கு (${weekStart} – ${today}):\n` +
            `• மொத்த செலவு: ${formatINR(weekExpenses)}\n` +
            `• மொத்த வருமானம்: ${formatINR(weekIncome)}` +
            (topCats ? `\n• முக்கிய செலவுகள்: ${topCats}` : '');
          break;
        case 'ml-IN':
          text =
            `ഈ ആഴ്ചയിലെ സാമ്പത്തിക കണക്ക് (${weekStart} – ${today}):\n` +
            `• ആകെ ചെലവ്: ${formatINR(weekExpenses)}\n` +
            `• ആകെ വരുമാനം: ${formatINR(weekIncome)}` +
            (topCats ? `\n• പ്രധാന ചെലവുകൾ: ${topCats}` : '');
          break;
        case 'hi-IN':
          text =
            `इस हफ्ते का कृषि हिसाब (${weekStart} – ${today}):\n` +
            `• कुल खर्च: ${formatINR(weekExpenses)}\n` +
            `• कुल आय: ${formatINR(weekIncome)}` +
            (topCats ? `\n• प्रमुख खर्च: ${topCats}` : '');
          break;
        default:
          text =
            `This week's farm finance (${weekStart} to ${today}):\n` +
            `• Total Expenses: ${formatINR(weekExpenses)}\n` +
            `• Total Income: ${formatINR(weekIncome)}` +
            (topCats ? `\n• Top expense categories: ${topCats}` : '');
      }
    }

    return {
      intent: 'ledger',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'local_ledger',
    };
  } catch (err) {
    console.warn('[vaani/localLedgerService] SQLite query failed:', err);
    return dbUnavailableReply(lang);
  }
}
