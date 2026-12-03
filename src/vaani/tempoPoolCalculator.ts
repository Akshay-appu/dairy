import { formatINR } from '../utils/format';
import { DEFAULT_VAANI_LOCATION, localizePlaceLabel } from './locationService';
import {
  analyzeNearbyCropMarkets,
  getLocalizedCropName,
  getLocalizedMarketName,
  lookupMandiPrice,
} from './mandiService';
import { VaaniLang, VaaniLocation, VaaniReply } from './types';
import { getLocalizedUnits, localizeCropByNameOrId, localizeUnitWord } from './vaaniI18n';

export interface TempoParticipant {
  name: string;
  units: number;
  unitLabel: string;
}

export interface TempoSplitShare extends TempoParticipant {
  shareAmount: number;
  percentage: number;
}

export interface TempoParsedInput {
  participants: TempoParticipant[];
  totalFare: number | null;
  cropName: string;
}

const TEMPO_TRIGGER_RE =
  /\b(tempo|split[\s-]?load|split\s+tempo|shared\s+tempo|pool\s+tempo|tempo\s+pool|truck\s+split|share\s+transport|shared\s+transport)\b|ಟೆಂಪೋ|ಟೆಂಪೊ|టెంపో|டெம்போ|ടെമ്പോ|टेम्पो/i;

export function hasTempoPoolSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  return TEMPO_TRIGGER_RE.test(combined);
}

export function parseTempoPoolQuery(rawQuery: string): TempoParsedInput | null {
  const raw = rawQuery.replace(/,/g, ' , ').trim();
  if (!raw) return null;

  const cropRecord = lookupMandiPrice(raw);
  const cropName = cropRecord?.crop ?? 'Tomato';

  // Extract total tempo fare: "tempo 1500", "tempo fare 1500", "1500 tempo"
  let totalFare: number | null = null;
  const fareAfter =
    /(?:tempo|truck|auto|van|fare|rent|transport|ಟೆಂಪೋ|ಟೆಂಪೊ|టెంపో|டெம்போ|ടെമ്പോ|टेम्पो)\s*(?:fare|rent|cost|is|₹|rs\.?)?\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)/i.exec(
      raw
    );
  const fareBefore =
    /(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s*(?:₹|rs\.?|rupees?)?\s*(?:tempo|truck|fare|rent)/i.exec(raw);

  const fareMatch = fareAfter ?? fareBefore;
  if (fareMatch) {
    const val = Number(fareMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      totalFare = Math.round(val);
    }
  }

  const withoutFare = fareMatch ? raw.replace(fareMatch[0], ' ') : raw;
  const participants: TempoParticipant[] = [];

  // Pattern 1: Named participants ("Akshay 12 crates, Ravi 18 crates")
  const namedRe =
    /([A-Za-z\u0900-\u0D7F]+)\s+(\d+(?:\.\d+)?)\s*(crates?|bags?|boxes?|quintals?|qtls?|ಕ್ರೇಟ್|ಚೀಲ|क्रेट|बोरी|கிரேட்|క్రేట్|ക്രേറ്റ്)/gi;
  let m: RegExpExecArray | null;
  while ((m = namedRe.exec(withoutFare)) !== null) {
    const candidateName = m[1].trim();
    if (/^(split|tempo|pool|for|and|with|total|share|load|of|in)$/i.test(candidateName)) {
      continue;
    }
    const units = Number(m[2]);
    if (Number.isFinite(units) && units > 0) {
      participants.push({
        name: candidateName.charAt(0).toUpperCase() + candidateName.slice(1),
        units,
        unitLabel: m[3].toLowerCase().startsWith('bag')
          ? 'bag'
          : m[3].toLowerCase().startsWith('q')
            ? 'qtl'
            : 'crate',
      });
    }
  }

  // Pattern 2: Unnamed split ("split tempo 1500 for 10 and 20 crates")
  if (participants.length === 0) {
    const unitMatch =
      /(crates?|bags?|boxes?|quintals?|qtls?|ಕ್ರೇಟ್|ಚೀಲ|क्रेट|बोरी|கிரேட்|క్రేట్|ക്രേറ്റ്)/i.exec(
        withoutFare
      );
    const unitLabel = unitMatch
      ? unitMatch[1].toLowerCase().startsWith('bag')
        ? 'bag'
        : unitMatch[1].toLowerCase().startsWith('q')
          ? 'qtl'
          : 'crate'
      : 'crate';
    const nums = Array.from(withoutFare.matchAll(/\b(\d+(?:\.\d+)?)\b/g))
      .map((x) => Number(x[1]))
      .filter((n) => Number.isFinite(n) && n > 0 && n < 1000);
    nums.forEach((n, idx) => {
      participants.push({
        name: `Farmer ${idx + 1}`,
        units: n,
        unitLabel,
      });
    });
  }

  if (participants.length === 0) {
    return null;
  }

  return {
    participants,
    totalFare,
    cropName,
  };
}

export function calculateTempoPoolSplit(
  participants: TempoParticipant[],
  totalFare: number
): {
  totalUnits: number;
  unitLabel: string;
  costPerUnit: number;
  shares: TempoSplitShare[];
} {
  const totalUnits = participants.reduce((acc, p) => acc + p.units, 0);
  const unitLabel = participants[0]?.unitLabel || 'crate';
  const costPerUnit = totalUnits > 0 ? Math.round((totalFare / totalUnits) * 100) / 100 : 0;

  let runningSum = 0;
  const shares: TempoSplitShare[] = participants.map((p, idx) => {
    const pct = totalUnits > 0 ? Math.round((p.units / totalUnits) * 100) : 0;
    const isLast = idx === participants.length - 1;
    const shareAmount = isLast
      ? Math.max(0, Math.round(totalFare - runningSum))
      : Math.round((totalFare * p.units) / totalUnits);
    runningSum += shareAmount;
    return {
      ...p,
      shareAmount,
      percentage: pct,
    };
  });

  return { totalUnits, unitLabel, costPerUnit, shares };
}

export function runTempoPoolCalculator(
  parsed: TempoParsedInput,
  lang: VaaniLang,
  userLocation?: VaaniLocation | null
): VaaniReply {
  const u = getLocalizedUnits(lang);
  const loc = userLocation ?? DEFAULT_VAANI_LOCATION;
  const locLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);
  const totalFare = parsed.totalFare ?? 1500;
  const split = calculateTempoPoolSplit(parsed.participants, totalFare);

  // Compare dispatching pooled load to Best Nearby APMC vs Nearest Local Market
  const cropRecord = lookupMandiPrice(parsed.cropName) ?? lookupMandiPrice('tomato');
  const cropDisplay = cropRecord
    ? getLocalizedCropName(cropRecord, lang)
    : localizeCropByNameOrId(parsed.cropName, lang);
  const analysis = cropRecord ? analyzeNearbyCropMarkets(cropRecord, loc, 3) : null;

  // Approximate quintals in pooled load (~20 kg/crate, 50 kg/bag, 100 kg/qtl)
  const kgPerUnit = split.unitLabel === 'qtl' ? 100 : split.unitLabel === 'bag' ? 50 : 20;
  const totalQuintals = Math.max(0.2, (split.totalUnits * kgPerUnit) / 100);
  const localizedUnitSingle = localizeUnitWord(split.unitLabel, lang, false);
  const localizedUnitPlural = localizeUnitWord(split.unitLabel, lang, true);

  let marketCompareLine = '';
  let targetMarketName = analysis
    ? getLocalizedMarketName(analysis.bestNetReturn.market, lang)
    : localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);

  if (analysis) {
    const nearest = analysis.nearest;
    const best = analysis.bestNetReturn;
    const nearestName = getLocalizedMarketName(nearest.market, lang);
    const bestName = getLocalizedMarketName(best.market, lang);
    const extraGross = Math.round((best.modalPrice - nearest.modalPrice) * totalQuintals);
    if (best.market.id !== nearest.market.id && extraGross > 100) {
      targetMarketName = bestName;
      marketCompareLine = formatMarketCompareGain(
        lang,
        cropDisplay,
        bestName,
        best.distanceKm,
        nearestName,
        extraGross
      );
    } else {
      targetMarketName = nearestName;
      marketCompareLine = formatMarketCompareNearest(
        lang,
        cropDisplay,
        nearestName,
        nearest.distanceKm,
        nearest.modalPrice
      );
    }
  }

  const shareLines = split.shares
    .map((s) => {
      const displayName = /^Farmer (\d+)$/i.test(s.name)
        ? s.name.replace(/^Farmer/i, u.farmerLabel)
        : s.name;
      const unitWord = localizeUnitWord(s.unitLabel, lang, s.units > 1);
      return `• ${displayName}: ${s.units} ${unitWord} (${s.percentage}%) → ${formatINR(s.shareAmount)}`;
    })
    .join('\n');

  const text = formatTempoReply({
    lang,
    totalUnits: split.totalUnits,
    unitLabel: localizedUnitSingle,
    totalFare,
    costPerUnit: split.costPerUnit,
    shareLines,
    marketCompareLine,
  });

  const shareText =
    `${locLabel} → ${targetMarketName}\n` +
    `${split.totalUnits} ${localizedUnitPlural} | ${formatINR(totalFare)} (${formatINR(split.costPerUnit)}/${localizedUnitSingle})\n` +
    `${shareLines}` +
    (marketCompareLine ? `\n${marketCompareLine}` : '');

  return {
    intent: 'tempo_pool',
    text,
    spokenText: text,
    sources: [{ name: u.sourceNearbyApmc, url: 'https://agmarknet.gov.in' }],
    trustBadge: 'calculator',
    shareText,
    shareLabel: getTempoShareLabel(lang),
  };
}

function getTempoShareLabel(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN': return 'ಟೆಂಪೋ ಡಿಸ್ಪ್ಯಾಚ್ ಸ್ಲಿಪ್ ಶೇರ್';
    case 'kn-en': return 'Share Driver Dispatch Slip';
    case 'te-IN': return 'డ్రైవర్ డిస్పాచ్ స్లిప్ షేర్';
    case 'ta-IN': return 'டெம்போ அனுப்புதல் சீட்டு பகிர்';
    case 'ml-IN': return 'ഡ്രൈവർ ഡിസ്പാച്ച് സ്ലിപ്പ്';
    case 'hi-IN': return 'टेम्पो डिस्पैच पर्ची शेयर';
    default: return 'Share Driver Dispatch Slip';
  }
}

function formatMarketCompareGain(
  lang: VaaniLang,
  crop: string,
  bestName: string,
  bestKm: number,
  nearestName: string,
  extraGross: number
): string {
  const gainStr = formatINR(extraGross);
  switch (lang) {
    case 'kn-IN':
      return `ಮಂಡಿ ಹೋಲಿಕೆ (${crop}): ಹತ್ತಿರದ ${nearestName} ಬದಲು ${bestName} (${bestKm} ಕಿ.ಮೀ) ಕಳುಹಿಸಿದರೆ ಈ ಲೋಡ್‌ಗೆ ಸುಮಾರು +${gainStr} ಹೆಚ್ಚು ಆದಾಯ.`;
    case 'kn-en':
      return `APMC Comparison (${crop}): ${nearestName} badalu ${bestName} (${bestKm} km) kaluhisidare ee load ge ~+${gainStr} extra gain.`;
    case 'te-IN':
      return `APMC పోలిక (${crop}): ${nearestName} బదులు ${bestName} (${bestKm} కి.మీ) పంపితే ఈ లోడ్‌కు ~+${gainStr} అదనపు లాభం.`;
    case 'ta-IN':
      return `APMC ஒப்பீடு (${crop}): ${nearestName} பதிலாக ${bestName} (${bestKm} கி.மீ) அனுப்பினால் இந்த லோடில் ~+${gainStr} கூடுதல் வருமானம்.`;
    case 'ml-IN':
      return `APMC താരതമ്യം (${crop}): ${nearestName} മാറ്റി ${bestName} (${bestKm} കി.മീ) അയച്ചാൽ ഈ ലോഡിൽ ~+${gainStr} കൂടുതൽ നേട്ടം.`;
    case 'hi-IN':
      return `मंडी तुलना (${crop}): ${nearestName} के बजाय ${bestName} (${bestKm} किमी) भेजने पर इस लोड में लगभग +${gainStr} अतिरिक्त लाभ।`;
    default:
      return `APMC Arbitrage (${crop}): Dispatching this pooled load to ${bestName} (${bestKm} km) vs ${nearestName} earns est. +${gainStr} extra gross return.`;
  }
}

function formatMarketCompareNearest(
  lang: VaaniLang,
  crop: string,
  nearestName: string,
  nearestKm: number,
  modalPrice: number
): string {
  const rateStr = formatINR(modalPrice);
  switch (lang) {
    case 'kn-IN':
      return `ಮಂಡಿ ಸಲಹೆ (${crop}): ಹತ್ತಿರದ ${nearestName} (${nearestKm} ಕಿ.ಮೀ, ${rateStr}/ಕ್ವಿಂ) ಅತ್ಯುತ್ತಮ ಆಯ್ಕೆ.`;
    case 'kn-en':
      return `APMC Advice (${crop}): Hattirada ${nearestName} (${nearestKm} km, ${rateStr}/qtl) best option ide.`;
    case 'te-IN':
      return `APMC సూచన (${crop}): సమీప ${nearestName} (${nearestKm} కి.మీ, ${rateStr}/క్విం) ఉత్తమ ఎంపిక.`;
    case 'ta-IN':
      return `APMC ஆலோசனை (${crop}): அருகிலுள்ள ${nearestName} (${nearestKm} கி.மீ, ${rateStr}/குவிம்) சிறந்தது.`;
    case 'ml-IN':
      return `APMC നിർദ്ദേശം (${crop}): സമീപ ${nearestName} (${nearestKm} കി.മീ, ${rateStr}/ക്വിൻ) മികച്ചതാണ്.`;
    case 'hi-IN':
      return `मंडी सलाह (${crop}): नजदीकी ${nearestName} (${nearestKm} किमी, ${rateStr}/क्विं) सबसे बेहतर विकल्प है।`;
    default:
      return `APMC Advice (${crop}): Nearest ${nearestName} (${nearestKm} km, ${rateStr}/qtl) is the best net return destination for this load.`;
  }
}

function formatTempoReply(p: {
  lang: VaaniLang;
  totalUnits: number;
  unitLabel: string;
  totalFare: number;
  costPerUnit: number;
  shareLines: string;
  marketCompareLine: string;
}): string {
  const { lang, totalUnits, unitLabel, totalFare, costPerUnit, shareLines, marketCompareLine } = p;
  const fareStr = formatINR(totalFare);
  const perUnitStr = formatINR(costPerUnit);

  switch (lang) {
    case 'kn-IN':
      return (
        `ಗ್ರಾಮ ಟೆಂಪೋ ಹಂಚಿಕೆ ಲೆಕ್ಕ (ಒಟ್ಟು ${totalUnits} ${unitLabel} • ಬಾಡಿಗೆ ${fareStr} • ಪ್ರತಿ ${unitLabel} ${perUnitStr}):\n` +
        `${shareLines}` +
        (marketCompareLine ? `\n• ${marketCompareLine}` : '')
      );
    case 'kn-en':
      return (
        `Village Split-Load Tempo Pool (${totalUnits} ${unitLabel}s • Fare ${fareStr} • ${perUnitStr}/${unitLabel}):\n` +
        `${shareLines}` +
        (marketCompareLine ? `\n• ${marketCompareLine}` : '')
      );
    case 'te-IN':
      return (
        `గ్రామ టెంపో షేర్ లెక్క (మొత్తం ${totalUnits} ${unitLabel} • బాడుగ ${fareStr} • ${perUnitStr}/${unitLabel}):\n` +
        `${shareLines}` +
        (marketCompareLine ? `\n• ${marketCompareLine}` : '')
      );
    case 'ta-IN':
      return (
        `கிராம டெம்போ பகிர்வு கணக்கு (மொத்தம் ${totalUnits} ${unitLabel} • வாடகை ${fareStr} • ${perUnitStr}/${unitLabel}):\n` +
        `${shareLines}` +
        (marketCompareLine ? `\n• ${marketCompareLine}` : '')
      );
    case 'ml-IN':
      return (
        `ഗ്രാമ ടെമ്പോ ഷെയർ കണക്ക് (ആകെ ${totalUnits} ${unitLabel} • വാടക ${fareStr} • ${perUnitStr}/${unitLabel}):\n` +
        `${shareLines}` +
        (marketCompareLine ? `\n• ${marketCompareLine}` : '')
      );
    case 'hi-IN':
      return (
        `गांव टेम्पो शेयर हिसाब (कुल ${totalUnits} ${unitLabel} • भाड़ा ${fareStr} • ${perUnitStr}/${unitLabel}):\n` +
        `${shareLines}` +
        (marketCompareLine ? `\n• ${marketCompareLine}` : '')
      );
    default:
      return (
        `Split-Load Tempo Pool (${totalUnits} ${unitLabel}s • Fare ${fareStr} • ${perUnitStr}/${unitLabel}):\n` +
        `${shareLines}` +
        (marketCompareLine ? `\n• ${marketCompareLine}` : '')
      );
  }
}
