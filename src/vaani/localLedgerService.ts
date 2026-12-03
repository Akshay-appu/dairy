import * as SQLite from 'expo-sqlite';
import { listEntries } from '../db/activitiesRepo';
import {
  getDailyGallaSummary,
  listCustomerKhataSummaries,
  shiftDateYmd,
} from '../db/customerBillsRepo';
import { listCustomerWallets } from '../db/customerWalletsRepo';
import { listFinanceEntries } from '../db/financeRepo';
import { listRateBookItems } from '../db/rateBookRepo';
import { formatINR, todayDateString } from '../utils/format';
import { VaaniLang, VaaniReply } from './types';

export interface VaaniLedgerContext {
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
}

export type LedgerQueryType = 'galla' | 'khata' | 'rate_book' | 'diary_logs' | 'weekly_expenses';

export function detectLedgerQueryType(normalized: string, raw: string): LedgerQueryType | null {
  const combined = `${normalized} ${raw.toLowerCase()}`;

  if (/\bgalla\b|ಗಲ್ಲಾ|गल्ला|கல்லா|today'?s?\s+sales?|daily\s+sales?|cash\s+in\s+drawer/.test(combined)) {
    return 'galla';
  }
  if (/\bkhata\b|\budhaar\b|pending\s+balance|due\s+balance|ಖಾತಾ|ಉದ್ರಿ|खाता|उधार|பாக்கி|கணக்கு\s+பாக்கி/.test(combined)) {
    return 'khata';
  }
  if (/\brate\s+book\b|my\s+rates?|shop\s+rates?|ದರ\s+ಪುಸ್ತಕ|रेट\s+बुक|விலை\s+புத்தகம்/.test(combined)) {
    return 'rate_book';
  }
  if (/\bdiary\b|recent\s+log|farm\s+log|my\s+activities|ಡೈರಿ|ದಾಖಲೆ|डायरी|நாட்குறிப்பு/.test(combined)) {
    return 'diary_logs';
  }
  if (
    /(?:this\s+week|weekly|my|recent|total)\s+(?:farm\s+)?(?:expense|spending|income|finance)|ಈ\s+ವಾರದ\s+ಖರ್ಚು|इस\s+हफ्ते\s+का\s+खर्च|இந்த\s+வார\s+செலவு/.test(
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
    'hi-IN':
      'आपका लोकल लेजर डेटाबेस अभी तैयार नहीं है। कृपया कुछ सेकंड बाद प्रयास करें या रिकॉर्ड टैब खोलें।',
    'ta-IN':
      'உங்கள் உள்ளூர் கணக்கு தரவுத்தளம் இப்போது தயாராக இல்லை. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.',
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
        if (lang === 'kn-IN') {
          text = `ಇಂದಿನ ಗಲ್ಲಾ (${today}): ಇಂದು ಇನ್ನೂ ಯಾವುದೇ ಬಿಲ್ ದಾಖಲಾಗಿಲ್ಲ. ಒಟ್ಟು ಮಾರಾಟ ₹0.00.`;
        } else if (lang === 'hi-IN') {
          text = `आज का गल्ला (${today}): आज अभी तक कोई बिल दर्ज नहीं हुआ है। कुल बिक्री ₹0.00।`;
        } else if (lang === 'ta-IN') {
          text = `இன்றைய கல்லா (${today}): இன்று இதுவரை எந்த பில்லும் பதிவு செய்யப்படவில்லை. மொத்த விற்பனை ₹0.00.`;
        } else {
          text = `Today's Galla (${today}): No bills recorded yet today. Total sales ₹0.00.`;
        }
      } else if (lang === 'kn-IN') {
        text =
          `ಇಂದಿನ ಗಲ್ಲಾ (${today} • ${galla.billsCount} ಬಿಲ್‌ಗಳು):\n` +
          `• ನಿವ್ವಳ ಮಾರಾಟ: ${formatINR(galla.netProduceSales)}\n` +
          `• ನಗದು (Cash): ${formatINR(galla.cashCollected)} | UPI: ${formatINR(galla.upiCollected)}\n` +
          `• ಗಲ್ಲಾ ನಗದು (Drawer): ${formatINR(galla.expectedCashInDrawer)}\n` +
          `• ಇಂದಿನ ಉದ್ರಿ (Udhaar): ${formatINR(galla.newUdhaarGiven)}`;
      } else if (lang === 'hi-IN') {
        text =
          `आज का गल्ला (${today} • ${galla.billsCount} बिल):\n` +
          `• शुद्ध बिक्री: ${formatINR(galla.netProduceSales)}\n` +
          `• नकद (Cash): ${formatINR(galla.cashCollected)} | UPI: ${formatINR(galla.upiCollected)}\n` +
          `• गल्ले में नकद: ${formatINR(galla.expectedCashInDrawer)}\n` +
          `• आज का उधार: ${formatINR(galla.newUdhaarGiven)}`;
      } else if (lang === 'ta-IN') {
        text =
          `இன்றைய கல்லா (${today} • ${galla.billsCount} பில்கள்):\n` +
          `• நிகர விற்பனை: ${formatINR(galla.netProduceSales)}\n` +
          `• ரொக்கம் (Cash): ${formatINR(galla.cashCollected)} | UPI: ${formatINR(galla.upiCollected)}\n` +
          `• கல்லா ரொக்கம்: ${formatINR(galla.expectedCashInDrawer)}\n` +
          `• இன்றைய பாக்கி (Udhaar): ${formatINR(galla.newUdhaarGiven)}`;
      } else {
        text =
          `Today's Galla (${today} • ${galla.billsCount} bills):\n` +
          `• Net Sales: ${formatINR(galla.netProduceSales)}\n` +
          `• Cash: ${formatINR(galla.cashCollected)} | UPI: ${formatINR(galla.upiCollected)}\n` +
          `• Expected Cash in Drawer: ${formatINR(galla.expectedCashInDrawer)}\n` +
          `• New Udhaar Given: ${formatINR(galla.newUdhaarGiven)}`;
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
        if (lang === 'kn-IN') {
          text = `ಬಾಕಿ ಖಾತಾ: ಯಾವುದೇ ಗ್ರಾಹಕರ ಬಾಕಿ ಇಲ್ಲ (₹0.00).` +
            (walletTotal > 0 ? ` ಗ್ರಾಹಕರ ವಾಲೆಟ್ ಮುಂಗಡ: ${formatINR(walletTotal)}.` : '');
        } else if (lang === 'hi-IN') {
          text = `बकाया खाता: किसी भी ग्राहक पर बकाया नहीं है (₹0.00)।` +
            (walletTotal > 0 ? ` ग्राहक वॉलेट एडवांस: ${formatINR(walletTotal)}।` : '');
        } else if (lang === 'ta-IN') {
          text = `நிலுவை கணக்கு: எந்த வாடிக்கையாளருக்கும் பாக்கி இல்லை (₹0.00).` +
            (walletTotal > 0 ? ` வாடிக்கையாளர் வாலட் முன்பணம்: ${formatINR(walletTotal)}.` : '');
        } else {
          text = `Pending Khata: No pending customer balances (₹0.00).` +
            (walletTotal > 0 ? ` Customer wallet advance held: ${formatINR(walletTotal)}.` : '');
        }
      } else {
        const topLines = pending
          .slice(0, 5)
          .map((c) => `• ${c.customerName}: ${formatINR(c.totalBalanceDue)} (${c.pendingBillsCount} bill${c.pendingBillsCount === 1 ? '' : 's'})`)
          .join('\n');

        if (lang === 'kn-IN') {
          text = `ಒಟ್ಟು ಬಾಕಿ ಖಾತಾ: ${formatINR(totalDue)} (${pending.length} ಗ್ರಾಹಕರು)\n${topLines}`;
        } else if (lang === 'hi-IN') {
          text = `कुल बकाया खाता: ${formatINR(totalDue)} (${pending.length} ग्राहक)\n${topLines}`;
        } else if (lang === 'ta-IN') {
          text = `மொத்த நிலுவை கணக்கு: ${formatINR(totalDue)} (${pending.length} வாடிக்கையாளர்கள்)\n${topLines}`;
        } else {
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
        if (lang === 'kn-IN') {
          text = 'ನಿಮ್ಮ ದರ ಪುಸ್ತಕದಲ್ಲಿ (Rate Book) ಇನ್ನೂ ಯಾವುದೇ ವಸ್ತುಗಳನ್ನು ಉಳಿಸಿಲ್ಲ. Quick Bill ನಲ್ಲಿ ನಿಮ್ಮ ಅಂಗಡಿ ದರಗಳನ್ನು ಸೇರಿಸಿ.';
        } else if (lang === 'hi-IN') {
          text = 'आपकी रेट बुक (Rate Book) में अभी कोई आइटम सेव नहीं है। Quick Bill में अपने भाव जोड़ें।';
        } else if (lang === 'ta-IN') {
          text = 'உங்கள் விலை புத்தகத்தில் (Rate Book) இன்னும் எந்த பொருளும் சேமிக்கப்படவில்லை. Quick Bill இல் விலைகளைச் சேர்க்கவும்.';
        } else {
          text = 'Your Rate Book has no saved items yet. Add your retail and wholesale rates in Quick Bill to check them by voice.';
        }
      } else {
        const matched = items.filter((item) =>
          normalizedQuery.includes(item.name.toLowerCase())
        );
        const listToShow = matched.length > 0 ? matched : items.slice(0, 6);
        const lines = listToShow
          .map(
            (it) =>
              `• ${it.name} (/${it.unit}): Retail ${formatINR(it.retailPrice)} | Wholesale ${formatINR(it.wholesalePrice)}`
          )
          .join('\n');

        if (lang === 'kn-IN') {
          text = `ನಿಮ್ಮ ದರ ಪುಸ್ತಕ (${items.length} ವಸ್ತುಗಳು):\n${lines}`;
        } else if (lang === 'hi-IN') {
          text = `आपकी रेट बुक (${items.length} आइटम):\n${lines}`;
        } else if (lang === 'ta-IN') {
          text = `உங்கள் விலை புத்தகம் (${items.length} பொருட்கள்):\n${lines}`;
        } else {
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
        if (lang === 'kn-IN') {
          text = 'ನಿಮ್ಮ ಕೃಷಿ ಡೈರಿಯಲ್ಲಿ ಇನ್ನೂ ಯಾವುದೇ ದಾಖಲೆಗಳಿಲ್ಲ. Diary ಟ್ಯಾಬ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಮೊದಲ ಕೃಷಿ ಕೆಲಸವನ್ನು ಸೇರಿಸಿ.';
        } else if (lang === 'hi-IN') {
          text = 'आपकी खेत की डायरी में अभी कोई एंट्री दर्ज नहीं है। Diary टैब में अपना पहला काम जोड़ें।';
        } else if (lang === 'ta-IN') {
          text = 'உங்கள் விவசாய நாட்குறிப்பில் இன்னும் எந்தப் பதிவும் இல்லை. Diary தாவலில் உங்கள் முதல் பணியைச் சேர்க்கவும்.';
        } else {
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

        if (lang === 'kn-IN') {
          text = `ನಿಮ್ಮ ಇತ್ತೀಚಿನ ಕೃಷಿ ಡೈರಿ ದಾಖಲೆಗಳು (ಒಟ್ಟು ${entries.length}):\n${lines}`;
        } else if (lang === 'hi-IN') {
          text = `आपकी हाल की खेत डायरी एंट्री (कुल ${entries.length}):\n${lines}`;
        } else if (lang === 'ta-IN') {
          text = `உங்கள் சமீபத்திய விவசாய நாட்குறிப்பு பதிவுகள் (மொத்தம் ${entries.length}):\n${lines}`;
        } else {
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
      if (lang === 'kn-IN') {
        text = `ಈ ವಾರದ ಕೃಷಿ ಖರ್ಚು (${weekStart} – ${today}): ಕಳೆದ 7 ದಿನಗಳಲ್ಲಿ ಯಾವುದೇ ಖರ್ಚು ಅಥವಾ ಆದಾಯ ದಾಖಲಾಗಿಲ್ಲ (₹0.00).`;
      } else if (lang === 'hi-IN') {
        text = `इस हफ्ते का कृषि खर्च (${weekStart} – ${today}): पिछले 7 दिनों में कोई खर्च या आय दर्ज नहीं हुई है (₹0.00)।`;
      } else if (lang === 'ta-IN') {
        text = `இந்த வார விவசாய செலவு (${weekStart} – ${today}): கடந்த 7 நாட்களில் எந்த செலவும் வருமானமும் பதிவாகவில்லை (₹0.00).`;
      } else {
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

      if (lang === 'kn-IN') {
        text =
          `ಈ ವಾರದ ಹಣಕಾಸು (${weekStart} – ${today}):\n` +
          `• ಒಟ್ಟು ಖರ್ಚು: ${formatINR(weekExpenses)}\n` +
          `• ಒಟ್ಟು ಆದಾಯ: ${formatINR(weekIncome)}` +
          (topCats ? `\n• ಪ್ರಮುಖ ಖರ್ಚುಗಳು: ${topCats}` : '');
      } else if (lang === 'hi-IN') {
        text =
          `इस हफ्ते का कृषि हिसाब (${weekStart} – ${today}):\n` +
          `• कुल खर्च: ${formatINR(weekExpenses)}\n` +
          `• कुल आय: ${formatINR(weekIncome)}` +
          (topCats ? `\n• प्रमुख खर्च: ${topCats}` : '');
      } else if (lang === 'ta-IN') {
        text =
          `இந்த வார விவசாயக் கணக்கு (${weekStart} – ${today}):\n` +
          `• மொத்த செலவு: ${formatINR(weekExpenses)}\n` +
          `• மொத்த வருமானம்: ${formatINR(weekIncome)}` +
          (topCats ? `\n• முக்கிய செலவுகள்: ${topCats}` : '');
      } else {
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
