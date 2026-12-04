import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { listEntries } from '../db/activitiesRepo';
import { getCrateSummary } from '../db/crateCustodyRepo';
import {
  listCustomerBills,
  listCustomerKhataSummaries,
  shiftDateYmd,
} from '../db/customerBillsRepo';
import { listFinanceEntries } from '../db/financeRepo';
import { getProfile } from '../db/profileRepo';
import { printHtmlOnWeb } from '../services/billPdf';
import { formatINR, todayDateString } from '../utils/format';
import { VaaniLedgerContext } from './localLedgerService';
import { DEFAULT_VAANI_LOCATION, localizePlaceLabel } from './locationService';
import {
  SuggestedCreditPassportCard,
  VaaniLang,
  VaaniLocation,
  VaaniReply,
} from './types';

const CREDIT_PASSPORT_RE =
  /\b(?:bank\s+(?:income\s+)?report|kcc\s+(?:loan|credit|report|passport)|credit\s+passport|6[\s-]*month\s+(?:cashflow|income|report|statement)|cashflow\s+pdf|loan\s+(?:report|statement)|bank\s+statement|income\s+statement)\b|ಬ್ಯಾಂಕ್\s*(?:ವರದಿ|ಆದಾಯ)|ಕೆಸಿಸಿ\s*(?:ಸಾಲ|ಪಾಸ್‌ಪೋರ್ಟ್|ವರದಿ)|ಕ್ರೆಡಿಟ್\s*ಪಾಸ್‌ಪೋರ್ಟ್|బ్యాంక్\s*(?:నివేదిక|ఆదాయ)|కెసిసి\s*(?:రుణ|పాస్‌పోర్ట్)|வங்கி\s*(?:அறிக்கை|வருமானம்)|கேசிசி\s*(?:கடன்|பாஸ்போர்ட்)|ബാങ്ക്\s*(?:റിപ്പോർട്ട്|വരുമാനം)|കെസിസി\s*(?:ലോൺ|പാസ്‌പോർട്ട്)|बैंक\s*(?:रिपोर्ट|आय)|केसीसी\s*(?:लोन|पासपोर्ट|रिपोर्ट)|क्रेडिट\s*पासपोर्ट/i;

export function hasCreditPassportSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  return CREDIT_PASSPORT_RE.test(combined);
}

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function buildCreditPassportReply(
  lang: VaaniLang,
  ledgerContext?: VaaniLedgerContext,
  userLocation?: VaaniLocation | null
): Promise<VaaniReply> {
  const today = todayDateString();
  const periodStart = shiftDateYmd(today, -180);
  const loc = userLocation ?? DEFAULT_VAANI_LOCATION;
  const fallbackLocLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);

  if (!ledgerContext?.db) {
    const noDb: Record<VaaniLang, string> = {
      'en-IN': 'Your local ledger database is still loading. Please try again in a moment to generate your Bank/KCC Credit Passport.',
      'kn-IN': 'ನಿಮ್ಮ ಸ್ಥಳೀಯ ಲೆಡ್ಜರ್ ಡೇಟಾಬೇಸ್ ಇನ್ನೂ ಲೋಡ್ ಆಗುತ್ತಿದೆ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      'kn-en': 'Nimma local ledger database innu load aagtide. Swalpa samaya bittu matte try maadi.',
      'te-IN': 'మీ లోకల్ లెడ్జర్ డేటాబేస్ ఇంకా లోడ్ అవుతోంది. కొద్దిసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.',
      'ta-IN': 'உங்கள் உள்ளூர் கணக்கு தரவுத்தளம் இன்னும் ஏற்றப்படுகிறது. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.',
      'ml-IN': 'നിങ്ങളുടെ ലോക്കൽ ലെഡ്ജർ ഡാറ്റാബേസ് ലോഡ് ചെയ്യുന്നു. അല്പം കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കുക.',
      'hi-IN': 'आपका लोकल लेजर डेटाबेस अभी लोड हो रहा है। कृपया कुछ सेकंड बाद प्रयास करें।',
    };
    const msg = noDb[lang] || noDb['en-IN'];
    return {
      intent: 'credit_passport',
      text: msg,
      spokenText: msg,
      sources: [],
      trustBadge: 'local_ledger',
    };
  }

  const { db, ownerId, workspaceId } = ledgerContext;
  const [financeAll, billsAll, khataAll, entriesAll, crateSummary, profile] = await Promise.all([
    listFinanceEntries(db, ownerId, workspaceId).catch(() => []),
    listCustomerBills(db, workspaceId).catch(() => []),
    listCustomerKhataSummaries(db, workspaceId).catch(() => []),
    listEntries(db, ownerId, workspaceId).catch(() => []),
    getCrateSummary(db, ownerId, workspaceId).catch(() => ({
      totalPendingCount: 0,
      totalDepositAtRisk: 0,
      pendingPartiesCount: 0,
      parties: [],
    })),
    getProfile(db, ownerId, workspaceId).catch(() => null),
  ]);

  const finance180 = financeAll.filter((f) => f.date >= periodStart && f.date <= today);
  const bills180 = billsAll.filter((b) => {
    const d = (b.createdAt || '').slice(0, 10);
    return b.status !== 'cancelled' && d >= periodStart && d <= today;
  });
  const entries180 = entriesAll.filter((e) => {
    const d = (e.createdAt || '').slice(0, 10);
    return d >= periodStart && d <= today;
  });

  const financeIncome = finance180
    .filter((f) => f.type === 'income')
    .reduce((sum, f) => sum + f.amount, 0);
  const totalExpenses = finance180
    .filter((f) => f.type === 'expense')
    .reduce((sum, f) => sum + f.amount, 0);
  const gallaTurnover = bills180.reduce((sum, b) => sum + (b.totalAmount || 0), 0);

  const totalIncome = Math.round((financeIncome + gallaTurnover) * 100) / 100;
  const totalTurnover = Math.round((totalIncome + totalExpenses) * 100) / 100;
  const netProfit = Math.round((totalIncome - totalExpenses) * 100) / 100;
  const netMarginPct =
    totalIncome > 0 ? Math.round((netProfit / totalIncome) * 1000) / 10 : 0;

  const activeMonthSet = new Set<string>();
  for (const f of finance180) activeMonthSet.add(f.date.slice(0, 7));
  for (const b of bills180) activeMonthSet.add((b.createdAt || '').slice(0, 7));
  for (const e of entries180) activeMonthSet.add((e.createdAt || '').slice(0, 7));
  activeMonthSet.delete('');

  // Count repeat buyers (customers with >= 2 bills in last 180 days or Khata history)
  const buyerCounts = new Map<string, number>();
  for (const b of bills180) {
    const name = (b.customerName || '').trim().toLowerCase();
    if (name) buyerCounts.set(name, (buyerCounts.get(name) ?? 0) + 1);
  }
  const repeatBuyersCount = Math.max(
    Array.from(buyerCounts.values()).filter((c) => c >= 2).length,
    khataAll.filter((k) => k.totalBillsCount >= 2).length
  );

  const farmerName =
    profile?.farmerName?.trim() ||
    profile?.ownerName?.trim() ||
    profile?.farmName?.trim() ||
    profile?.shopName?.trim() ||
    'BS Vaani User';
  const profileLoc = [profile?.village, profile?.district, profile?.state]
    .map((x) => x?.trim())
    .filter(Boolean)
    .join(', ');
  const locationLabel = profileLoc || fallbackLocLabel;

  const isSparse = finance180.length === 0 && bills180.length === 0 && entries180.length === 0;

  const card: SuggestedCreditPassportCard = {
    periodStart,
    periodEnd: today,
    farmerName,
    locationLabel,
    totalTurnover,
    totalIncome,
    totalExpenses,
    netProfit,
    netMarginPct,
    activeMonths: activeMonthSet.size,
    billsCount: bills180.length,
    gallaTurnover: Math.round(gallaTurnover * 100) / 100,
    repeatBuyersCount,
    diaryActivitiesCount: entries180.length,
    pendingCratesCount: crateSummary.totalPendingCount,
    pendingCratesValue: crateSummary.totalDepositAtRisk,
    isSparse,
  };

  let text = '';
  if (isSparse) {
    switch (lang) {
      case 'kn-IN':
        text =
          `6 ತಿಂಗಳ ಬ್ಯಾಂಕ್ / ಕೆಸಿಸಿ ಕ್ರೆಡಿಟ್ ಪಾಸ್‌ಪೋರ್ಟ್ (${periodStart} – ${today}):\n` +
          `• ಕಳೆದ 180 ದಿನಗಳಲ್ಲಿ ಇನ್ನೂ ಆದಾಯ, ಖರ್ಚು ಅಥವಾ ಬಿಲ್ ದಾಖಲೆಗಳು ಇಲ್ಲ (₹0.00).\n` +
          `• ಧ್ವನಿಯಲ್ಲಿ ಮಾರಾಟ ಮತ್ತು ಖರ್ಚು ದಾಖಲಿಸಿ, ನಂತರ ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ ಪಿಡಿಎಫ್ ವರದಿ ಪಡೆಯಿರಿ.`;
        break;
      case 'kn-en':
        text =
          `6-Month Bank / KCC Credit Passport (${periodStart} – ${today}):\n` +
          `• Last 180 days nalli innu income, expense athava bill records illa (₹0.00).\n` +
          `• Daily sales mattu kharchu voice nalli save maadi, matte PDF export maadi.`;
        break;
      case 'te-IN':
        text =
          `6 నెలల బ్యాంక్ / కెసిసి క్రెడిట్ పాస్‌పోర్ట్ (${periodStart} – ${today}):\n` +
          `• గత 180 రోజుల్లో ఇంకా ఆదాయం, ఖర్చు లేదా బిల్లు నమోదులు లేవు (₹0.00).\n` +
          `• వాయిస్‌తో అమ్మకాలు & ఖర్చులు నమోదు చేసి పిడిఎఫ్ నివేదిక తీసుకోండి.`;
        break;
      case 'ta-IN':
        text =
          `6 மாத வங்கி / கேசிசி கடன் பாஸ்போர்ட் (${periodStart} – ${today}):\n` +
          `• கடந்த 180 நாட்களில் வருமானம், செலவு அல்லது பில் பதிவுகள் இல்லை (₹0.00).\n` +
          `• குரலில் விற்பனை & செலவுகளைப் பதிவு செய்து பிடிஎஃப் அறிக்கை எடுக்கலாம்.`;
        break;
      case 'ml-IN':
        text =
          `6 മാസ ബാങ്ക് / കെസിസി ക്രെഡിറ്റ് പാസ്‌പോർട്ട് (${periodStart} – ${today}):\n` +
          `• കഴിഞ്ഞ 180 ദിവസത്തിനുള്ളിൽ വരുമാനമോ ചെലവോ ബില്ലുകളോ രേഖപ്പെടുത്തിയിട്ടില്ല (₹0.00).\n` +
          `• ശബ്ദത്തിലൂടെ വിൽപ്പനയും ചെലവും ചേർത്ത് പിഡിഎഫ് റിപ്പോർട്ട് എടുക്കാം.`;
        break;
      case 'hi-IN':
        text =
          `6 महीने का बैंक / केसीसी क्रेडिट पासपोर्ट (${periodStart} – ${today}):\n` +
          `• पिछले 180 दिनों में अभी कोई आय, खर्च या बिल दर्ज नहीं है (₹0.00)।\n` +
          `• बोलकर बिक्री और खर्च दर्ज करें, फिर नीचे से पीडीएफ रिपोर्ट डाउनलोड करें।`;
        break;
      default:
        text =
          `6-Month Bank / KCC Credit Passport (${periodStart} to ${today}):\n` +
          `• 0 recorded finance entries, bills, or diary logs found in the last 180 days (₹0.00).\n` +
          `• Record your sales and expenses by voice to build a strong bankable ledger, or export your current PDF statement below.`;
    }
  } else {
    switch (lang) {
      case 'kn-IN':
        text =
          `6 ತಿಂಗಳ ಬ್ಯಾಂಕ್ / ಕೆಸಿಸಿ ಕ್ರೆಡಿಟ್ ಪಾಸ್‌ಪೋರ್ಟ್ (${periodStart} – ${today}):\n` +
          `• ಒಟ್ಟು ಆದಾಯ: ${formatINR(totalIncome)} | ಒಟ್ಟು ಖರ್ಚು: ${formatINR(totalExpenses)}\n` +
          `• ನಿವ್ವಳ ಲಾಭ: ${formatINR(netProfit)} (${netMarginPct}%) • ಸಕ್ರಿಯ ತಿಂಗಳು: ${activeMonthSet.size}\n` +
          `• ಗಲ್ಲಾ ಬಿಲ್‌ಗಳು: ${bills180.length} | ನಿಯಮಿತ ಖರೀದಿದಾರರು: ${repeatBuyersCount} | ಡೈರಿ ದಾಖಲೆ: ${entries180.length}\n` +
          `• ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ ಬ್ಯಾಂಕ್ / ಕೆಸಿಸಿ ಪಿಡಿಎಫ್ ವರದಿ ಪಡೆಯಿರಿ.`;
        break;
      case 'kn-en':
        text =
          `6-Month Bank / KCC Credit Passport (${periodStart} – ${today}):\n` +
          `• Total Income: ${formatINR(totalIncome)} | Expenses: ${formatINR(totalExpenses)}\n` +
          `• Net Profit: ${formatINR(netProfit)} (${netMarginPct}% margin) • Active months: ${activeMonthSet.size}\n` +
          `• Galla Bills: ${bills180.length} | Repeat Buyers: ${repeatBuyersCount} | Diary Logs: ${entries180.length}\n` +
          `• Kelage tap maadi Bank/KCC PDF statement export maadi.`;
        break;
      case 'te-IN':
        text =
          `6 నెలల బ్యాంక్ / కెసిసి క్రెడిట్ పాస్‌పోర్ట్ (${periodStart} – ${today}):\n` +
          `• మొత్తం ఆదాయం: ${formatINR(totalIncome)} | మొత్తం ఖర్చు: ${formatINR(totalExpenses)}\n` +
          `• నికర లాభం: ${formatINR(netProfit)} (${netMarginPct}%) • చురుకైన నెలలు: ${activeMonthSet.size}\n` +
          `• గల్లా బిల్లులు: ${bills180.length} | నిరంతర కొనుగోలుదారులు: ${repeatBuyersCount} | డైరీ నమోదులు: ${entries180.length}\n` +
          `• కింద నొక్కి బ్యాంక్ / కెసిసి పిడిఎఫ్ నివేదిక డౌన్‌లోడ్ చేయండి.`;
        break;
      case 'ta-IN':
        text =
          `6 மாத வங்கி / கேசிசி கடன் பாஸ்போர்ட் (${periodStart} – ${today}):\n` +
          `• மொத்த வருமானம்: ${formatINR(totalIncome)} | மொத்த செலவு: ${formatINR(totalExpenses)}\n` +
          `• நிகர லாபம்: ${formatINR(netProfit)} (${netMarginPct}%) • செயல்பட்ட மாதங்கள்: ${activeMonthSet.size}\n` +
          `• கல்லா பில்கள்: ${bills180.length} | தொடர் வாடிக்கையாளர்கள்: ${repeatBuyersCount} | பதிவுகள்: ${entries180.length}\n` +
          `• கீழே தட்டி வங்கி / கேசிசி பிடிஎஃப் அறிக்கையை எடுக்கவும்.`;
        break;
      case 'ml-IN':
        text =
          `6 മാസ ബാങ്ക് / കെസിസി ക്രെഡിറ്റ് പാസ്‌പോർട്ട് (${periodStart} – ${today}):\n` +
          `• ആകെ വരുമാനം: ${formatINR(totalIncome)} | ആകെ ചെലവ്: ${formatINR(totalExpenses)}\n` +
          `• അറ്റാദായം: ${formatINR(netProfit)} (${netMarginPct}%) • സജീവ മാസങ്ങൾ: ${activeMonthSet.size}\n` +
          `• ഗല്ല ബില്ലുകൾ: ${bills180.length} | സ്ഥിരം ഉപഭോക്താക്കൾ: ${repeatBuyersCount} | ഡയറി: ${entries180.length}\n` +
          `• താഴെ ടാപ്പ് ചെയ്ത് ബാങ്ക് / കെസിസി പിഡിഎഫ് റിപ്പോർട്ട് എടുക്കാം.`;
        break;
      case 'hi-IN':
        text =
          `6 महीने का बैंक / केसीसी क्रेडिट पासपोर्ट (${periodStart} – ${today}):\n` +
          `• कुल आय: ${formatINR(totalIncome)} | कुल खर्च: ${formatINR(totalExpenses)}\n` +
          `• शुद्ध लाभ: ${formatINR(netProfit)} (${netMarginPct}%) • सक्रिय महीने: ${activeMonthSet.size}\n` +
          `• गल्ला बिल: ${bills180.length} | नियमित खरीदार: ${repeatBuyersCount} | डायरी एंट्री: ${entries180.length}\n` +
          `• नीचे दबाकर बैंक / केसीसी पीडीएफ रिपोर्ट डाउनलोड करें।`;
        break;
      default:
        text =
          `6-Month Bank / KCC Credit Passport (${periodStart} to ${today}):\n` +
          `• Total Income: ${formatINR(totalIncome)} | Total Expenses: ${formatINR(totalExpenses)}\n` +
          `• Net Surplus: ${formatINR(netProfit)} (${netMarginPct}% margin) • Active Operating Months: ${activeMonthSet.size}\n` +
          `• Galla Bills: ${bills180.length} | Repeat Buyers: ${repeatBuyersCount} | Farm Diary Logs: ${entries180.length}\n` +
          `• Tap "Export Bank/KCC PDF Report" below to generate your formal digital statement.`;
    }
  }

  return {
    intent: 'credit_passport',
    text,
    spokenText: text,
    sources: [],
    trustBadge: 'local_ledger',
    suggestedCreditPassport: card,
    shareText: text,
  };
}

export function buildCreditPassportHtml(
  card: SuggestedCreditPassportCard,
  lang: VaaniLang
): string {
  const generatedAt = new Date().toLocaleString('en-IN');
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8" />
  <title>BS Vaani Bank & KCC Credit Passport</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16241B; margin: 0; padding: 0; }
    .card { max-width: 680px; margin: 0 auto; border: 1.5px solid #C6DEC9; border-radius: 14px; overflow: hidden; }
    .hdr { background: #1B5E20; color: #FFFFFF; padding: 20px 24px; }
    .hdr h1 { margin: 0; font-size: 21px; font-weight: 800; }
    .hdr p { margin: 5px 0 0; font-size: 12px; color: #D7F3DA; }
    .meta { padding: 14px 24px; background: #F4FAF5; border-bottom: 1px solid #D9EAD9; font-size: 13px; line-height: 1.7; }
    .grid { display: flex; flex-wrap: wrap; gap: 12px; padding: 18px 24px; }
    .kpi { flex: 1 1 28%; min-width: 145px; padding: 12px; border-radius: 10px; background: #F9FCF9; border: 1px solid #DCECE0; }
    .kpi .lbl { font-size: 11px; color: #526558; font-weight: 700; text-transform: uppercase; }
    .kpi .val { font-size: 18px; font-weight: 800; color: #1B5E20; margin-top: 4px; }
    .tbl { width: 100%; border-collapse: collapse; margin: 0 24px 18px; max-width: calc(100% - 48px); font-size: 13px; }
    .tbl td { padding: 9px 6px; border-bottom: 1px solid #E5EFE7; }
    .tbl td:last-child { text-align: right; font-weight: 700; }
    .note { margin: 0 24px 18px; padding: 12px 14px; border-radius: 10px; background: #FFF8E1; border: 1px solid #FFE082; font-size: 11.5px; color: #5D4037; line-height: 1.5; }
    .ftr { padding: 12px 24px; background: #F4FAF5; border-top: 1px solid #DCECE0; font-size: 11px; color: #526558; text-align: center; }
  </style>
</head>
<body>
  <div class="card">
    <div class="hdr">
      <h1>BS VAANI · Bank &amp; KCC Digital Credit Passport</h1>
      <p>Self-Reported Digital Farm &amp; Trade Ledger Statement · Backed by User's Google Drive</p>
    </div>
    <div class="meta">
      <div><strong>Account Holder / Farm:</strong> ${escapeHtml(card.farmerName)}</div>
      <div><strong>Location:</strong> ${escapeHtml(card.locationLabel)}</div>
      <div><strong>Statement Window (180 Days):</strong> ${escapeHtml(card.periodStart)} to ${escapeHtml(card.periodEnd)}</div>
      <div><strong>Generated:</strong> ${escapeHtml(generatedAt)}</div>
    </div>
    <div class="grid">
      <div class="kpi"><div class="lbl">Total Turnover</div><div class="val">${escapeHtml(formatINR(card.totalTurnover))}</div></div>
      <div class="kpi"><div class="lbl">Total Income</div><div class="val">${escapeHtml(formatINR(card.totalIncome))}</div></div>
      <div class="kpi"><div class="lbl">Total Expenses</div><div class="val" style="color:#B71C1C;">${escapeHtml(formatINR(card.totalExpenses))}</div></div>
      <div class="kpi"><div class="lbl">Net Surplus</div><div class="val">${escapeHtml(formatINR(card.netProfit))}</div></div>
      <div class="kpi"><div class="lbl">Net Margin</div><div class="val">${escapeHtml(card.netMarginPct)}%</div></div>
      <div class="kpi"><div class="lbl">Active Months</div><div class="val">${escapeHtml(card.activeMonths)} / 6</div></div>
    </div>
    <table class="tbl">
      <tr><td>Galla Sales Turnover (180d)</td><td>${escapeHtml(formatINR(card.gallaTurnover))} (${escapeHtml(card.billsCount)} bills)</td></tr>
      <tr><td>Repeat Buyers Recorded</td><td>${escapeHtml(card.repeatBuyersCount)}</td></tr>
      <tr><td>Farm Diary Activities Logged (180d)</td><td>${escapeHtml(card.diaryActivitiesCount)}</td></tr>
      <tr><td>Active Crate / Bardana Deposit Value</td><td>${escapeHtml(formatINR(card.pendingCratesValue))} (${escapeHtml(card.pendingCratesCount)} units)</td></tr>
    </table>
    <div class="note">
      <strong>Disclosure:</strong> This statement is generated strictly from the user's own local SQLite records inside BS Vaani / BhoomiShakti Diary and backed up solely to the user's personal Google Drive. All totals reflect actual recorded entries without estimates or fabricated figures.
    </div>
    <div class="ftr">BS Vaani · BhoomiShakti Diary · Offline-First Digital Agri-Trade Ledger</div>
  </div>
</body>
</html>`;
}

export async function exportBankKccCreditPassportPdf(
  card: SuggestedCreditPassportCard,
  lang: VaaniLang
): Promise<{ ok: boolean; isWeb?: boolean }> {
  const html = buildCreditPassportHtml(card, lang);
  if (Platform.OS === 'web') {
    printHtmlOnWeb(html);
    return { ok: true, isWeb: true };
  }

  const { uri } = await Print.printToFileAsync({ html });
  const fileName = `BS-Vaani-Credit-Passport-${card.periodEnd}.pdf`;
  const targetDir = FileSystem.cacheDirectory || FileSystem.documentDirectory || '';
  const targetUri = targetDir ? `${targetDir}${fileName}` : uri;
  if (targetUri !== uri) {
    await FileSystem.copyAsync({ from: uri, to: targetUri }).catch(() => {});
  }
  const shareUri = targetUri !== uri ? targetUri : uri;
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(shareUri, {
      mimeType: 'application/pdf',
      dialogTitle: 'BS Vaani Bank & KCC Credit Passport',
      UTI: 'com.adobe.pdf',
    });
  }
  return { ok: true };
}
