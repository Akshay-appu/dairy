import { shiftDateYmd } from '../db/customerBillsRepo';
import { listFinanceEntries } from '../db/financeRepo';
import { formatINR, todayDateString } from '../utils/format';
import { VaaniLedgerContext } from './localLedgerService';
import { DEFAULT_VAANI_LOCATION, localizePlaceLabel } from './locationService';
import {
  analyzeNearbyCropMarkets,
  getLocalizedCropName,
  getLocalizedMarketName,
  lookupMandiPrice,
} from './mandiService';
import { MandiRecord, VaaniLang, VaaniLocation, VaaniReply } from './types';
import { getLocalizedUnits, localizeCropByNameOrId, localizeUnitWord } from './vaaniI18n';

export interface AuctionParsedInput {
  bidRate: number;
  unit: 'crate' | 'quintal' | 'bag' | 'kg';
  quantity: number | null;
  cropRecord: MandiRecord | null;
  cropLabel: string;
  userStatedCost: number | null;
}

const AUCTION_TRIGGER_RE =
  /\b(auction|bid|bidding|break[\s-]?even|breakeven|lot\s+bid|mandi\s+bid|haraju)\b|ಹರಾಜು|ಬಿಡ್|వేలం|బిడ్|ஏலம்|ലേലം|नीलामी|बोली/i;

const UNIT_WEIGHT_KG: Record<AuctionParsedInput['unit'], number> = {
  crate: 20, // Standard South Indian tomato/veg crate ~20 kg
  bag: 50, // Standard gunny/onion bag ~50 kg
  quintal: 100,
  kg: 1,
};

const STANDARD_APMC_COMM_PCT = 4;

export function hasAuctionCopilotSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  return AUCTION_TRIGGER_RE.test(combined);
}

function normalizeAuctionUnit(raw?: string): AuctionParsedInput['unit'] {
  const s = (raw || '').toLowerCase();
  if (/quintal|qtl|ಕ್ವಿಂಟಾಲ್|क्विंटल|குவிண்டால்|క్వింటాల్|ക്വിന്റൽ/.test(s)) return 'quintal';
  if (/bag|ಚೀಲ|बोरी|மூட்டை|బస్తా|ചാക്ക്/.test(s)) return 'bag';
  if (/kg|kilo|ಕೆಜಿ|किलो|கிலோ|కిలో|കിലോ/.test(s)) return 'kg';
  return 'crate';
}

export function parseAuctionQuery(
  rawQuery: string,
  normalized: string
): AuctionParsedInput | null {
  const combined = `${normalized} ${rawQuery.toLowerCase()}`.replace(/,/g, ' ');
  const cropRecord = lookupMandiPrice(combined);
  const cropLabel = cropRecord?.crop ?? 'Tomato';

  // Optional user-stated cost (e.g. "cost 12000", "expense 15000")
  let userStatedCost: number | null = null;
  const costMatch = /(?:cost|expense|spent|investment|ಖರ್ಚು|खर्च|செலவு|ఖర్చు|ചെലവ്)\s*(?:of|is|₹|rs\.?)?\s*(\d+(?:\.\d+)?)/i.exec(
    combined
  );
  if (costMatch) {
    const val = Number(costMatch[1]);
    if (Number.isFinite(val) && val > 0) userStatedCost = val;
  }

  // Extract explicit bid rate: "auction 440 per crate", "bid 1800 quintal", "bid @ 440"
  let bidRate = 0;
  let rateUnit: AuctionParsedInput['unit'] | null = null;

  const bidExplicit =
    /(?:auction|bid|bidding|break[\s-]?even|breakeven|haraju|ಹರಾಜು|ಬಿಡ್|వేలం|ஏலம்|ലേലം|नीलामी|बोली)\s*(?:at|@|of|is|₹|rs\.?)?\s*(\d+(?:\.\d+)?)\s*(?:\/|per)?\s*(crates?|boxes?|quintals?|qtls?|bags?|kgs?)?/i.exec(
      combined
    );
  const perUnitMatch =
    /(\d+(?:\.\d+)?)\s*(?:\/|per)\s*(crates?|boxes?|quintals?|qtls?|bags?|kgs?)/i.exec(combined);

  if (perUnitMatch) {
    bidRate = Number(perUnitMatch[1]);
    rateUnit = normalizeAuctionUnit(perUnitMatch[2]);
  } else if (bidExplicit) {
    bidRate = Number(bidExplicit[1]);
    if (bidExplicit[2]) rateUnit = normalizeAuctionUnit(bidExplicit[2]);
  }

  // Extract quantity with unit (e.g., "40 crates", "10 quintals", "20 bags")
  let quantity: number | null = null;
  let qtyUnit: AuctionParsedInput['unit'] | null = null;

  const qtyMatches = Array.from(
    combined.matchAll(
      /(\d+(?:\.\d+)?)\s*(crates?|boxes?|quintals?|qtls?|bags?|kgs?|ಕ್ರೇಟ್|ಕ್ವಿಂಟಾಲ್|क्रेट|क्विंटल|கிரேட்|குவிண்டால்|క్రేట్|క్వింటాల్|ക്രേറ്റ്|ക്വിന്റൽ)/gi
    )
  );

  for (const m of qtyMatches) {
    const val = Number(m[1]);
    // Skip if this exact number was the bidRate right before "per crate"
    if (perUnitMatch && m.index === perUnitMatch.index) continue;
    if (bidExplicit && val === bidRate && !rateUnit && qtyMatches.length > 1) continue;
    if (Number.isFinite(val) && val > 0) {
      quantity = val;
      qtyUnit = normalizeAuctionUnit(m[2]);
      break;
    }
  }

  // If user gave e.g. "bid 440 40 crates tomato" where bidExplicit had no unit, use qtyUnit
  const unit: AuctionParsedInput['unit'] = rateUnit ?? qtyUnit ?? (bidRate >= 700 ? 'quintal' : 'crate');

  if (!Number.isFinite(bidRate) || bidRate <= 0) {
    return null;
  }

  return {
    bidRate,
    unit,
    quantity,
    cropRecord,
    cropLabel,
    userStatedCost,
  };
}

interface ResolvedCropExpense {
  totalExpense: number | null;
  source: 'user_stated' | 'crop_matched' | 'recent_60d' | 'none';
  matchedCount: number;
}

async function resolveSavedCropExpense(
  cropLabel: string,
  cropAliases: string[],
  userStatedCost: number | null,
  ledgerCtx?: VaaniLedgerContext
): Promise<ResolvedCropExpense> {
  if (userStatedCost !== null && userStatedCost > 0) {
    return { totalExpense: userStatedCost, source: 'user_stated', matchedCount: 1 };
  }
  if (!ledgerCtx?.db) {
    return { totalExpense: null, source: 'none', matchedCount: 0 };
  }
  try {
    const today = todayDateString();
    const start60d = shiftDateYmd(today, -60);
    const entries = await listFinanceEntries(ledgerCtx.db, ledgerCtx.ownerId, ledgerCtx.workspaceId);
    const recentExpenses = entries.filter(
      (e) => e.type === 'expense' && e.date >= start60d && e.date <= today
    );
    if (recentExpenses.length === 0) {
      return { totalExpense: null, source: 'none', matchedCount: 0 };
    }

    const keywords = [cropLabel.toLowerCase(), ...cropAliases.map((a) => a.toLowerCase())];
    const cropMatched = recentExpenses.filter((e) => {
      const hay = `${e.category} ${e.notes}`.toLowerCase();
      return keywords.some((k) => k.length >= 3 && hay.includes(k));
    });

    if (cropMatched.length > 0) {
      const sum = cropMatched.reduce((acc, e) => acc + e.amount, 0);
      return { totalExpense: Math.round(sum), source: 'crop_matched', matchedCount: cropMatched.length };
    }

    const total60d = recentExpenses.reduce((acc, e) => acc + e.amount, 0);
    return { totalExpense: Math.round(total60d), source: 'recent_60d', matchedCount: recentExpenses.length };
  } catch {
    return { totalExpense: null, source: 'none', matchedCount: 0 };
  }
}

export async function runAuctionCopilot(
  parsed: AuctionParsedInput,
  lang: VaaniLang,
  ledgerCtx?: VaaniLedgerContext,
  userLocation?: VaaniLocation | null
): Promise<VaaniReply> {
  const qty = parsed.quantity ?? 1;
  const loc = userLocation ?? DEFAULT_VAANI_LOCATION;

  const grossSale = Math.round(parsed.bidRate * qty);
  const commissionAmt = Math.round((grossSale * STANDARD_APMC_COMM_PCT) / 100);
  // Realistic local transport + hamali estimate (~₹25/crate or ₹120/quintal)
  const totalQuintals = Math.max(0.1, (qty * UNIT_WEIGHT_KG[parsed.unit]) / 100);
  const estTransport = Math.round(totalQuintals * 120);
  const netReturn = Math.max(0, grossSale - commissionAmt - estTransport);
  const bidPerQuintal = Math.round((parsed.bidRate / UNIT_WEIGHT_KG[parsed.unit]) * 100);
  const netPerQuintal = Math.round(netReturn / totalQuintals);

  const expenseInfo = await resolveSavedCropExpense(
    parsed.cropLabel,
    parsed.cropRecord?.aliases ?? [],
    parsed.userStatedCost,
    ledgerCtx
  );

  const profitLoss =
    expenseInfo.totalExpense !== null ? netReturn - expenseInfo.totalExpense : null;

  // Compare against nearby APMCs
  const recordForMandi = parsed.cropRecord ?? lookupMandiPrice('tomato');
  const nearbyAnalysis = recordForMandi
    ? analyzeNearbyCropMarkets(recordForMandi, loc, 3)
    : null;
  const bestMarket = nearbyAnalysis?.bestNetReturn ?? null;
  const bestAltGainPerQtl = bestMarket ? bestMarket.netReturnPerQuintal - netPerQuintal : 0;
  const bestAltExtraTotal = Math.round(bestAltGainPerQtl * totalQuintals);

  type VerdictKind = 'accept' | 'hold' | 'try_nearby';
  let verdict: VerdictKind = 'accept';
  if (bestMarket && bestAltGainPerQtl >= 180) {
    verdict = 'try_nearby';
  } else if (profitLoss !== null && profitLoss < 0) {
    verdict = bestMarket && bestAltGainPerQtl >= 80 ? 'try_nearby' : 'hold';
  } else if (nearbyAnalysis && bidPerQuintal < nearbyAnalysis.nearest.minPrice) {
    verdict = 'hold';
  }

  const u = getLocalizedUnits(lang);
  const localizedCrop = parsed.cropRecord
    ? getLocalizedCropName(parsed.cropRecord, lang)
    : localizeCropByNameOrId(parsed.cropLabel, lang);
  const localizedUnit = localizeUnitWord(parsed.unit, lang, qty > 1);
  const locLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);

  const grossStr = formatINR(grossSale);
  const commStr = formatINR(commissionAmt);
  const transStr = formatINR(estTransport);
  const netStr = formatINR(netReturn);
  const rateStr = formatINR(parsed.bidRate);
  const altMarketStr = bestMarket
    ? `${getLocalizedMarketName(bestMarket.market, lang)} (${bestMarket.distanceKm} ${u.km}, ${u.approx} ${formatINR(bestMarket.modalPrice)}${u.perQtl})`
    : '';

  const text = formatAuctionReply({
    lang,
    crop: localizedCrop,
    qty,
    unit: localizedUnit,
    rateStr,
    grossStr,
    commStr,
    transStr,
    netStr,
    expenseInfo,
    profitLoss,
    verdict,
    altMarketStr,
    bestAltExtraTotal,
  });

  const shareText = `${text}\n${locLabel}`;

  return {
    intent: 'auction_copilot',
    text,
    spokenText: text,
    sources: [
      { name: u.sourceNearbyApmc, url: 'https://agmarknet.gov.in' },
    ],
    trustBadge: expenseInfo.source === 'crop_matched' || expenseInfo.source === 'recent_60d'
      ? 'local_ledger'
      : 'calculator',
    shareText,
    shareLabel: getAuctionShareLabel(lang),
  };
}

function getAuctionShareLabel(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN': return 'ಹರಾಜು ತೀರ್ಪು ಶೇರ್';
    case 'kn-en': return 'Share Auction Verdict';
    case 'te-IN': return 'వేలం తీర్పు షేర్';
    case 'ta-IN': return 'ஏல முடிவு பகிர்';
    case 'ml-IN': return 'ലേല വിധി ഷെയർ';
    case 'hi-IN': return 'नीलामी फैसला शेयर';
    default: return 'Share Auction Verdict';
  }
}

function formatAuctionReply(p: {
  lang: VaaniLang;
  crop: string;
  qty: number;
  unit: string;
  rateStr: string;
  grossStr: string;
  commStr: string;
  transStr: string;
  netStr: string;
  expenseInfo: ResolvedCropExpense;
  profitLoss: number | null;
  verdict: 'accept' | 'hold' | 'try_nearby';
  altMarketStr: string;
  bestAltExtraTotal: number;
}): string {
  const {
    lang,
    crop,
    qty,
    unit,
    rateStr,
    grossStr,
    commStr,
    transStr,
    netStr,
    expenseInfo,
    profitLoss,
    verdict,
    altMarketStr,
    bestAltExtraTotal,
  } = p;

  const expVal = expenseInfo.totalExpense !== null ? formatINR(expenseInfo.totalExpense) : '';
  const plVal = profitLoss !== null ? formatINR(Math.abs(profitLoss)) : '';
  const isProfit = (profitLoss ?? 0) >= 0;

  switch (lang) {
    case 'kn-IN': {
      const expLine =
        expenseInfo.source === 'none'
          ? '• ಉಳಿಸಿದ ಬೆಳೆ ಖರ್ಚು ಕಂಡುಬಂದಿಲ್ಲ — 4% APMC ಕಮಿಷನ್ + ಸಾಗಣೆ ಕಳೆದು ನಿವ್ವಳ ತೋರಿಸಲಾಗಿದೆ.'
          : `• ದಾಖಲಾದ ಖರ್ಚು: ${expVal} → ${isProfit ? `ನಿವ್ವಳ ಲಾಭ +${plVal}` : `ನಷ್ಟ -${plVal}`}`;
      const vLine =
        verdict === 'try_nearby'
          ? `ತೀರ್ಪು: ಹತ್ತಿರದ ${altMarketStr} ಪ್ರಯತ್ನಿಸಿ (ಅಂದಾಜು +${formatINR(Math.max(0, bestAltExtraTotal))} ಹೆಚ್ಚು ಸಿಗಬಹುದು).`
          : verdict === 'hold'
            ? 'ತೀರ್ಪು: ಸ್ವಲ್ಪ ತಡೆಯಿರಿ (Hold) — ಈ ಬಿಡ್ ಕಡಿಮೆ ಇದೆ, ಉತ್ತಮ ಬಿಡ್ ಕೇಳಿ.'
            : 'ತೀರ್ಪು: ಒಪ್ಪಿಕೊಳ್ಳಬಹುದು (Accept) — ಈ ಹರಾಜು ಬಿಡ್ ನ್ಯಾಯಯುತ ನಿವ್ವಳ ಆದಾಯ ನೀಡುತ್ತದೆ.';
      return (
        `ಹರಾಜು ಬ್ರೇಕ್-ಈವನ್ (${crop} • ${qty} ${unit} × ${rateStr}):\n` +
        `• ಒಟ್ಟು ಮಾರಾಟ: ${grossStr}\n` +
        `• 4% ಕಮಿಷನ್ (${commStr}) + ಸಾಗಣೆ (~${transStr}) → ನಿವ್ವಳ: ${netStr}\n` +
        `${expLine}\n${vLine}`
      );
    }
    case 'kn-en': {
      const expLine =
        expenseInfo.source === 'none'
          ? '• Saved crop expense sigalilla — 4% APMC comm + transport kaledu net toriside.'
          : `• Saved expense: ${expVal} → ${isProfit ? `Net Profit +${plVal}` : `Loss -${plVal}`}`;
      const vLine =
        verdict === 'try_nearby'
          ? `Verdict: Try nearby ${altMarketStr} (~+${formatINR(Math.max(0, bestAltExtraTotal))} extra net return).`
          : verdict === 'hold'
            ? 'Verdict: Hold — bid kadime ide, innu better bid keli.'
            : 'Verdict: Accept — ee auction bid fair net return koduttade.';
      return (
        `Auction Ear Break-Even (${crop} • ${qty} ${unit} × ${rateStr}):\n` +
        `• Gross Sale: ${grossStr}\n` +
        `• 4% Comm (${commStr}) + Transport (~${transStr}) → Net: ${netStr}\n` +
        `${expLine}\n${vLine}`
      );
    }
    case 'te-IN': {
      const expLine =
        expenseInfo.source === 'none'
          ? '• సేవ్ చేసిన పంట ఖర్చు లేదు — 4% APMC కమిషన్ + రవాణా తర్వాత నికర విలువ చూపిస్తున్నాము.'
          : `• సేవ్ చేసిన ఖర్చు: ${expVal} → ${isProfit ? `నికర లాభం +${plVal}` : `నష్టం -${plVal}`}`;
      const vLine =
        verdict === 'try_nearby'
          ? `తీర్పు: సమీప ${altMarketStr} ప్రయత్నించండి (~+${formatINR(Math.max(0, bestAltExtraTotal))} అదనపు ఆదాయం).`
          : verdict === 'hold'
            ? 'తీర్పు: ఆగండి (Hold) — ఈ బిడ్ తక్కువగా ఉంది, మెరుగైన ధర అడగండి.'
            : 'తీర్పు: అంగీకరించండి (Accept) — ఈ వేలం ధర మంచి నికర లాభాన్ని ఇస్తుంది.';
      return (
        `వేలం బ్రేక్-ఈవెన్ (${crop} • ${qty} ${unit} × ${rateStr}):\n` +
        `• మొత్తం అమ్మకం: ${grossStr}\n` +
        `• 4% కమిషన్ (${commStr}) + రవాణా (~${transStr}) → నికర: ${netStr}\n` +
        `${expLine}\n${vLine}`
      );
    }
    case 'ta-IN': {
      const expLine =
        expenseInfo.source === 'none'
          ? '• சேமித்த பயிர் செலவு இல்லை — 4% APMC கமிஷன் + போக்குவரத்து கழித்து நிகர தொகை காட்டப்பட்டுள்ளது.'
          : `• சேமித்த செலவு: ${expVal} → ${isProfit ? `நிகர லாபம் +${plVal}` : `நஷ்டம் -${plVal}`}`;
      const vLine =
        verdict === 'try_nearby'
          ? `முடிவு: அருகிலுள்ள ${altMarketStr} முயற்சிக்கவும் (~+${formatINR(Math.max(0, bestAltExtraTotal))} கூடுதல் வருமானம்).`
          : verdict === 'hold'
            ? 'முடிவு: காத்திருங்கள் (Hold) — இந்த ஏல விலை குறைவாக உள்ளது.'
            : 'முடிவு: ஏற்கலாம் (Accept) — இந்த ஏல விலை நல்ல நிகர வருமானம் தருகிறது.';
      return (
        `ஏல பிரேக்-ஈவன் (${crop} • ${qty} ${unit} × ${rateStr}):\n` +
        `• மொத்த விற்பனை: ${grossStr}\n` +
        `• 4% கமிஷன் (${commStr}) + போக்குவரத்து (~${transStr}) → நிகர: ${netStr}\n` +
        `${expLine}\n${vLine}`
      );
    }
    case 'ml-IN': {
      const expLine =
        expenseInfo.source === 'none'
          ? '• സേവ് ചെയ്ത വിള ചെലവ് ഇല്ല — 4% APMC കമ്മീഷനും ഗതാഗതവും കഴിച്ച് അറ്റ തുക കാണിക്കുന്നു.'
          : `• രേഖപ്പെടുത്തിയ ചെലവ്: ${expVal} → ${isProfit ? `അറ്റ ലാഭം +${plVal}` : `നഷ്ടം -${plVal}`}`;
      const vLine =
        verdict === 'try_nearby'
          ? `വിധി: സമീപ ${altMarketStr} ശ്രമിക്കുക (~+${formatINR(Math.max(0, bestAltExtraTotal))} കൂടുതൽ ലാഭം).`
          : verdict === 'hold'
            ? 'വിധി: കാത്തിരിക്കുക (Hold) — ഈ ലേല നിരക്ക് കുറവാണ്.'
            : 'വിധി: സ്വീകരിക്കാം (Accept) — ഈ ലേല നിരക്ക് നല്ല അറ്റ വരുമാനം നൽകുന്നു.';
      return (
        `ലേല ബ്രേക്ക്-ഈവൻ (${crop} • ${qty} ${unit} × ${rateStr}):\n` +
        `• ആകെ വിൽപ്പന: ${grossStr}\n` +
        `• 4% കമ്മീഷൻ (${commStr}) + ഗതാഗതം (~${transStr}) → അറ്റ തുക: ${netStr}\n` +
        `${expLine}\n${vLine}`
      );
    }
    case 'hi-IN': {
      const expLine =
        expenseInfo.source === 'none'
          ? '• सेव किया गया फसल खर्च नहीं मिला — 4% APMC कमीशन + भाड़ा घटाकर शुद्ध आय दिखाई गई है।'
          : `• दर्ज खर्च: ${expVal} → ${isProfit ? `शुद्ध लाभ +${plVal}` : `नुकसान -${plVal}`}`;
      const vLine =
        verdict === 'try_nearby'
          ? `फैसला: नजदीकी ${altMarketStr} आज़माएं (लगभग +${formatINR(Math.max(0, bestAltExtraTotal))} अधिक शुद्ध आय)।`
          : verdict === 'hold'
            ? 'फैसला: रुकें (Hold) — यह बोली कम है, बेहतर भाव मांगें।'
            : 'फैसला: स्वीकार करें (Accept) — यह बोली अच्छा शुद्ध रिटर्न दे रही है।';
      return (
        `नीलामी ब्रेक-ईवन (${crop} • ${qty} ${unit} × ${rateStr}):\n` +
        `• कुल बिक्री: ${grossStr}\n` +
        `• 4% कमीशन (${commStr}) + भाड़ा (~${transStr}) → शुद्ध: ${netStr}\n` +
        `${expLine}\n${vLine}`
      );
    }
    default: {
      const expLine =
        expenseInfo.source === 'none'
          ? '• No saved crop expense found — showing gross-to-net after 4% APMC commission + est. transport.'
          : expenseInfo.source === 'recent_60d'
            ? `• Recent 60d saved expenses (${expenseInfo.matchedCount}): ${expVal} → ${isProfit ? `Est. Profit +${plVal}` : `Shortfall -${plVal}`}`
            : `• Saved ${crop} expenses: ${expVal} → ${isProfit ? `Net Profit +${plVal}` : `Loss -${plVal}`}`;
      const vLine =
        verdict === 'try_nearby'
          ? `Verdict: Try Nearby APMC — ${altMarketStr} offers roughly +${formatINR(Math.max(0, bestAltExtraTotal))} better net return.`
          : verdict === 'hold'
            ? 'Verdict: Hold — this bid is below break-even or local floor; negotiate a higher lot rate.'
            : 'Verdict: Accept — this bid gives a healthy net return at current APMC rates.';
      return (
        `Auction Ear Break-Even (${crop} • ${qty} ${unit} × ${rateStr}):\n` +
        `• Gross Sale: ${grossStr}\n` +
        `• Est. 4% APMC Comm (${commStr}) + Transport (~${transStr}) → Net Return: ${netStr}\n` +
        `${expLine}\n${vLine}`
      );
    }
  }
}
