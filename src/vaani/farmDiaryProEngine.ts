import * as SQLite from 'expo-sqlite';
import {
  computeCropBreakEvenSummary,
  detectBorewellDropoff,
  getActivePumpSession,
  getMusterSummaryByPerson,
  listMusterEntries,
  listRecentPumpLogs,
  startPumpSession,
  stopPumpSession,
  type CropBreakEvenSummary,
  type MusterEntryType,
  type PersonMusterSummary,
} from '../db/farmDiaryProRepo';
import type { SmartAlarmCategory, SmartAlarmRoleScope } from '../db/smartAlarmsRepo';
import { formatINR } from '../utils/format';
import {
  getFarmDiaryProStrings,
  type TankChemicalId,
} from './farmDiaryProI18n';
import type { VaaniLedgerContext } from './localLedgerService';
import { DEFAULT_VAANI_LOCATION, localizePlaceLabel } from './locationService';
import { fetchLiveAgmarknetPrices, lookupMandiPrice } from './mandiService';
import type { VaaniLang, VaaniLocation, VaaniReply } from './types';
import { localizeCropByNameOrId } from './vaaniI18n';
import { fetchLiveWeather } from './weatherService';

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function normalizeIndicDigits(input: string): string {
  return input
    .replace(/[\u0CE6-\u0CEF]/g, (c) => String(c.charCodeAt(0) - 0x0ce6))
    .replace(/[\u0966-\u096F]/g, (c) => String(c.charCodeAt(0) - 0x0966))
    .replace(/[\u0C66-\u0C6F]/g, (c) => String(c.charCodeAt(0) - 0x0c66))
    .replace(/[\u0BE6-\u0BEF]/g, (c) => String(c.charCodeAt(0) - 0x0be6))
    .replace(/[\u0D66-\u0D6F]/g, (c) => String(c.charCodeAt(0) - 0x0d66));
}

// ============================================================================
// MODULE 1: LIVE BREAK-EVEN METER
// ============================================================================

export interface BreakEvenMandiComparison {
  summary: CropBreakEvenSummary;
  cropDisplayName: string;
  costPerKg: number;
  mandiRatePerKg: number | null;
  marginPerKg: number | null;
  marketLabel: string | null;
  isLiveMandi: boolean;
  status: 'profit' | 'tight' | 'loss' | 'no_rate';
  spokenVerdict: string;
}

export async function compareBreakEvenWithMandi(
  summary: CropBreakEvenSummary,
  userLocation: VaaniLocation = DEFAULT_VAANI_LOCATION,
  lang: VaaniLang = 'en-IN'
): Promise<BreakEvenMandiComparison> {
  const ui = getFarmDiaryProStrings(lang);
  const cropDisplayName =
    localizeCropByNameOrId(summary.target.cropName, lang) || summary.target.cropName;

  let mandiRatePerKg: number | null = null;
  let marketLabel: string | null = null;
  let isLiveMandi = false;

  try {
    const live = await fetchLiveAgmarknetPrices(userLocation, summary.target.cropName);
    if (live.records.length > 0 && live.records[0].modalPrice > 0) {
      mandiRatePerKg = round2(live.records[0].modalPrice / 100);
      marketLabel = live.records[0].market || live.records[0].district || userLocation.district;
      isLiveMandi = live.isLive;
    }
  } catch {
    // Fall back to offline reference
  }

  if (mandiRatePerKg == null) {
    const ref = lookupMandiPrice(summary.target.cropName);
    if (ref && ref.modalPrice > 0) {
      mandiRatePerKg = round2(ref.modalPrice / 100);
      marketLabel = ref.market || userLocation.district;
      isLiveMandi = false;
    }
  }

  const costPerKg = round2(summary.costPerKg);
  const marginPerKg = mandiRatePerKg != null ? round2(mandiRatePerKg - costPerKg) : null;

  let status: BreakEvenMandiComparison['status'] = 'no_rate';
  if (marginPerKg != null) {
    if (marginPerKg >= 3) status = 'profit';
    else if (marginPerKg >= 0) status = 'tight';
    else status = 'loss';
  }

  const statusText =
    status === 'profit'
      ? ui.statusProfit
      : status === 'tight'
        ? ui.statusTight
        : status === 'loss'
          ? ui.statusLoss
          : '';

  const spokenVerdict =
    mandiRatePerKg != null && marginPerKg != null
      ? `${cropDisplayName}: ${ui.costPerKgLabel} ${formatINR(costPerKg)}, ${ui.mandiRateLabel} ${formatINR(mandiRatePerKg)}, ${ui.marginLabel} ${marginPerKg >= 0 ? '+' : ''}${formatINR(marginPerKg)}. ${statusText}.`
      : `${cropDisplayName}: ${ui.totalSpentLabel} ${formatINR(summary.totalCost)}, ${ui.costPerKgLabel} ${formatINR(costPerKg)}.`;

  return {
    summary,
    cropDisplayName,
    costPerKg,
    mandiRatePerKg,
    marginPerKg,
    marketLabel,
    isLiveMandi,
    status,
    spokenVerdict,
  };
}

// ============================================================================
// MODULE 2: LIVE SPRAY-WIND TRAFFIC LIGHT + TANK-MIX GUARD
// ============================================================================

export type SprayWindowLevel = 'GREEN' | 'AMBER' | 'RED';

export interface LiveSprayWindowVerdict {
  level: SprayWindowLevel;
  label: string;
  advice: string;
  windKmh: number;
  tempC: number;
  rainProbNext6h: number;
  locationLabel: string;
  isOfflineCache: boolean;
  spokenVerdict: string;
}

export async function evaluateLiveSprayWindow(
  userLocation: VaaniLocation = DEFAULT_VAANI_LOCATION,
  lang: VaaniLang = 'en-IN'
): Promise<LiveSprayWindowVerdict> {
  const ui = getFarmDiaryProStrings(lang);
  const weather = await fetchLiveWeather({ userLocation });
  const windKmh = weather.windKmh;
  const tempC = weather.tempC;
  const rainProbNext6h = weather.rainProbNext6h;
  const locationLabel = localizePlaceLabel(
    weather.placeName,
    weather.district,
    weather.state,
    lang
  );

  let level: SprayWindowLevel = 'GREEN';
  if (windKmh > 18 || tempC > 36 || rainProbNext6h >= 40) {
    level = 'RED';
  } else if (windKmh > 12 || tempC > 33 || rainProbNext6h >= 25) {
    level = 'AMBER';
  }

  const label =
    level === 'GREEN'
      ? ui.sprayGreenLabel
      : level === 'AMBER'
        ? ui.sprayAmberLabel
        : ui.sprayRedLabel;
  const advice =
    level === 'GREEN'
      ? ui.sprayGreenAdvice
      : level === 'AMBER'
        ? ui.sprayAmberAdvice
        : ui.sprayRedAdvice;

  const spokenVerdict = `${locationLabel}: ${label}. ${ui.windLabel} ${windKmh} km/h, ${ui.tempLabel} ${tempC}°C, ${ui.rain6hLabel} ${rainProbNext6h}%. ${advice}`;

  return {
    level,
    label,
    advice,
    windKmh,
    tempC,
    rainProbNext6h,
    locationLabel,
    isOfflineCache: Boolean(weather.isOfflineCache),
    spokenVerdict,
  };
}

export type TankMixVerdictLevel = 'SAFE' | 'CAUTION' | 'DO_NOT_MIX';

export interface TankMixCheckResult {
  verdict: TankMixVerdictLevel;
  verdictLabel: string;
  warnings: string[];
  walesSteps: string[];
  spokenAdvice: string;
}

export const ALL_TANK_CHEMICAL_IDS: TankChemicalId[] = [
  'copper',
  'sulphur',
  'neem_oil',
  'mancozeb',
  'insecticide',
  'npk_soluble',
  'calcium_nitrate',
  'humic_tonic',
  'bio_trichoderma',
  'sticker',
];

export function checkTankMixCompatibility(
  selectedIds: TankChemicalId[],
  lang: VaaniLang = 'en-IN',
  currentTempC?: number | null
): TankMixCheckResult {
  const ui = getFarmDiaryProStrings(lang);
  const set = new Set<TankChemicalId>(selectedIds);
  const dangers: string[] = [];
  const cautions: string[] = [];

  if (set.has('copper') && set.has('npk_soluble')) {
    dangers.push(ui.incompatCopperNpk);
  }
  if (set.has('copper') && set.has('bio_trichoderma')) {
    dangers.push(ui.incompatCopperBio);
  }
  if (set.has('sulphur') && set.has('neem_oil')) {
    dangers.push(ui.incompatSulphurNeem);
  }
  if (set.has('calcium_nitrate') && (set.has('npk_soluble') || set.has('sulphur'))) {
    dangers.push(ui.incompatCalciumNpk);
  }
  if (set.has('mancozeb') && set.has('bio_trichoderma')) {
    dangers.push(ui.incompatFungicideBio);
  }
  if (set.has('sulphur') && typeof currentTempC === 'number' && currentTempC > 32) {
    cautions.push(ui.incompatSulphurHeat);
  }
  if (set.size >= 4) {
    cautions.push(ui.cautionManyChems);
  }

  let verdict: TankMixVerdictLevel = 'SAFE';
  if (dangers.length > 0) verdict = 'DO_NOT_MIX';
  else if (cautions.length > 0) verdict = 'CAUTION';

  const verdictLabel =
    verdict === 'DO_NOT_MIX'
      ? ui.verdictDanger
      : verdict === 'CAUTION'
        ? ui.verdictCaution
        : ui.verdictSafe;

  const warnings = [...dangers, ...cautions];
  const detailSpoken = warnings.length > 0 ? warnings.join(' ') : ui.verdictSafeDesc;
  const spokenAdvice = `${verdictLabel}. ${detailSpoken}`;

  return {
    verdict,
    verdictLabel,
    warnings,
    walesSteps: ui.walesSteps,
    spokenAdvice,
  };
}

// ============================================================================
// MODULE 3: VOICE MUSTER PARSER & WHATSAPP SETTLEMENT SLIP
// ============================================================================

export interface ParsedVoiceMusterDraft {
  entryType: MusterEntryType;
  workerOrOwnerName: string;
  units: number;
  unitRate: number;
  advancePaid: number;
  taskLabel: string;
}

export function parseVoiceMusterCommand(
  rawText: string,
  lang: VaaniLang = 'en-IN'
): ParsedVoiceMusterDraft | null {
  const clean = normalizeIndicDigits(rawText).trim();
  if (!clean) return null;

  const isTractor =
    /tractor|rotavator|plough|tiller|harvester|ಟ್ರ್ಯಾಕ್ಟರ್|ರೋಟವೇಟರ್|ట్రాక్టర్|டிராக்டர்|ട്രാക്ടർ|ट्रैक्टर|रोटावेटर/i.test(
      clean
    );
  const entryType: MusterEntryType = isTractor ? 'tractor' : 'labour';

  // Extract advance paid if mentioned
  let advancePaid = 0;
  const advMatch =
    /(?:advance|ಮುಂಗಡ|అడ్వాన్స్|முன்பணம்|അഡ്വാൻസ്|एडवांस)\s*(?:₹|rs\.?|rupees?)?\s*(\d+(?:\.\d+)?)/i.exec(
      clean
    ) ||
    /(\d+(?:\.\d+)?)\s*(?:₹|rs\.?)?\s*(?:advance|ಮುಂಗಡ|అడ్వాన్స్|முன்பணம்|അഡ്വാൻസ്|एडवांस)/i.exec(
      clean
    );
  if (advMatch) {
    advancePaid = round2(Number(advMatch[1]) || 0);
  }

  // Extract units (hours for tractor, days/workers for labour)
  let units = 1;
  if (isTractor) {
    const hrMatch =
      /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|ಗಂಟೆ|గంటలు|மணி|മണിക്കൂർ|घंटे|घंटा)/i.exec(clean);
    if (hrMatch) units = Math.max(0.25, round2(Number(hrMatch[1]) || 1));
  } else {
    if (/half\s*day|ಅರ್ಧ\s*ದಿನ|అర\s*రోజు|அரை\s*நாள்|അര\s*ദിവസം|आधा\s*दिन/i.test(clean)) {
      units = 0.5;
    } else {
      const unitMatch =
        /(\d+(?:\.\d+)?)\s*(?:days?|women|men|workers?|coolie|people|ದಿನ|ಜನ|ಕೂಲಿ|రోజులు|మంది|நாட்கள்|நபர்|ദിവസം|പേർ|दिन|मज़दूर|लोग)/i.exec(
          clean
        );
      if (unitMatch) {
        units = Math.max(0.5, round2(Number(unitMatch[1]) || 1));
      }
    }
  }

  // Extract rate (prefer explicit `@ 900` / `at 900` / `₹350` or largest number >= 100 that isn't the advance)
  let unitRate = isTractor ? 900 : 350;
  const explicitRate =
    /(?:at|@|rate|₹|rs\.?)\s*(\d+(?:\.\d+)?)/i.exec(clean);
  if (explicitRate) {
    const val = Number(explicitRate[1]);
    if (val >= 50 && val !== advancePaid) {
      unitRate = round2(val);
    }
  } else {
    const allNums = (clean.match(/\d+(?:\.\d+)?/g) || [])
      .map(Number)
      .filter((n) => Number.isFinite(n) && n >= 100 && n !== advancePaid && n !== units);
    if (allNums.length > 0) {
      unitRate = round2(allNums[0]);
    }
  }

  // Extract name (first word/two words not matching numbers or keywords)
  const stripped = clean
    .replace(/\d+(?:\.\d+)?/g, ' ')
    .replace(
      /\b(?:tractor|rotavator|ploughing|weeding|harvesting|spraying|full|half|day|days|hours?|hrs?|women|men|workers?|coolie|advance|paid|rate|at|for|rs|rupees)\b/gi,
      ' '
    )
    .replace(
      /ಟ್ರ್ಯಾಕ್ಟರ್|ರೋಟವೇಟರ್|ಕೂಲಿ|ಮುಂಗಡ|ಗಂಟೆ|ದಿನ|ట్రాక్టర్|కూలీ|అడ్వాన్స్|டிராக்டர்|கூலி|முன்பணம்|ട്രാക്ടർ|കൂലി|അഡ്വാൻസ്|ट्रैक्टर|मज़दूर|एडवांस|घंटे|दिन/g,
      ' '
    )
    .replace(/[,.:₹@/-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = stripped.split(' ').filter((w) => w.length >= 2);
  const fallbackName = isTractor
    ? getFarmDiaryProStrings(lang).tabTractor
    : getFarmDiaryProStrings(lang).tabLabour;
  const workerOrOwnerName =
    words.length > 0 ? words.slice(0, 2).join(' ') : fallbackName;

  return {
    entryType,
    workerOrOwnerName,
    units,
    unitRate,
    advancePaid,
    taskLabel: clean.slice(0, 60),
  };
}

export function buildMusterSettlementWhatsAppText(
  summary: PersonMusterSummary,
  farmName: string,
  upiUri: string | null,
  lang: VaaniLang = 'en-IN'
): string {
  const ui = getFarmDiaryProStrings(lang);
  const unitWord = summary.entryType === 'tractor' ? ui.hoursLabel.split(' ')[0] : ui.daysLabel.split(' ')[0];
  const lines: string[] = [
    `*${ui.slipTitle}* — ${farmName || 'BS Diary'}`,
    `${summary.workerOrOwnerName} (${summary.entryType === 'tractor' ? ui.tabTractor : ui.tabLabour})`,
    `${unitWord}: ${summary.totalUnits} × ${formatINR(summary.avgRate)}`,
    `${ui.grossLabel}: ${formatINR(summary.unpaidGross || summary.grossEarned)}`,
  ];
  if ((summary.unpaidAdvances || summary.totalAdvances) > 0) {
    lines.push(
      `${ui.advancesDeductedLabel}: -${formatINR(summary.unpaidAdvances || summary.totalAdvances)}`
    );
  }
  lines.push(`*${ui.netPayableLabel}: ${formatINR(summary.netPayable)}*`);
  if (upiUri) {
    lines.push(`${ui.slipPayViaUpi}: ${upiUri}`);
  }
  return lines.join('\n');
}

// ============================================================================
// MODULE 4: BOREWELL TIMER & 3-PHASE POWER-SLOT ALARM HELPER
// ============================================================================

export function formatPumpElapsedHhmmss(startedAtIso: string, nowMs: number = Date.now()): string {
  const startMs = Date.parse(startedAtIso);
  if (!Number.isFinite(startMs)) return '00:00:00';
  const totalSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function computeTenMinutesBeforeSlot(slotLabel: string): string {
  const m = /(\d{1,2}):(\d{2})/.exec(slotLabel);
  const startHour = m ? Math.max(0, Math.min(23, Number(m[1]))) : 2;
  const startMin = m ? Math.max(0, Math.min(59, Number(m[2]))) : 0;
  let totalMin = startHour * 60 + startMin - 10;
  if (totalMin < 0) totalMin += 24 * 60;
  const hh = Math.floor(totalMin / 60) % 24;
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function buildPowerSlotAlarmPayload(
  slotLabel: string,
  plotName: string,
  lang: VaaniLang = 'en-IN'
): {
  roleScope: SmartAlarmRoleScope;
  category: SmartAlarmCategory;
  title: string;
  voiceMessage: string;
  triggerTimeHhmm: string;
  repeatDaily: boolean;
} {
  const ui = getFarmDiaryProStrings(lang);
  const triggerTimeHhmm = computeTenMinutesBeforeSlot(slotLabel);
  const title = `${ui.powerAlarmTitlePrefix} (${slotLabel}) · ${plotName}`;
  const voiceMessage = `${title}. ${ui.pumpStartBtn}.`;
  return {
    roleScope: 'farmer',
    category: 'custom',
    title,
    voiceMessage,
    triggerTimeHhmm,
    repeatDaily: true,
  };
}

// ============================================================================
// BS VAANI VOICE INTENT INTEGRATION
// ============================================================================

export function hasFarmDiaryProSignal(query: string): boolean {
  const lower = query.toLowerCase();
  // Break-even queries
  if (
    /break[\s-]*even|cost\s+per\s+kg|ಬ್ರೇಕ್[\s-]*ಈವನ್|ಕೆಜಿ\s*ವೆಚ್ಚ|ಬೆಳೆ\s*ವೆಚ್ಚ|బ్రేక్[\s-]*ఈవెన్|ప్రేక్|பிரேக்[\s-]*ஈவன்|ബ്രേക്ക്[\s-]*ഈവൻ|ब्रेक[\s-]*ईवन|लागत\s*प्रति\s*किलो/i.test(
      lower
    )
  ) {
    return true;
  }
  // Tank-mix compatibility queries
  if (
    /(?:can\s+i\s+)?mix\b.*(?:copper|sulphur|sulfur|neem|npk|calcium|mancozeb|trichoderma|bio)|tank[\s-]*mix|ಟ್ಯಾಂಕ್[\s-]*ಮಿಕ್ಸ್|ಕಾಪರ್.*(?:ಬೆರೆಸ|ಮಿಕ್ಸ್)|ಸಲ್ಫರ್.*(?:ಬೆರೆಸ|ಮಿಕ್ಸ್)|ట్యాంక్[\s-]*మిక్స్|டேங்க்[\s-]*மிக்ஸ்|ടാങ്ക്[\s-]*മിക്സ്|टैंक[\s-]*मिक्स|कॉपर.*(?:मिला|मिक्स)/i.test(
      lower
    )
  ) {
    return true;
  }
  // Spray window / wind check queries
  if (
    /spray\s*window|safe\s+to\s+spray|ಸ್ಪ್ರೇ\s*ವಿಂಡೋ|ಸಿಂಪಡಣೆ\s*ಸಮಯ|పిచికారీ\s*సమయం|தெளிப்பு\s*நேரம்|സ്പ്രേ\s*സമയം|छिड़काव\s*(?:का\s*)?समय/i.test(
      lower
    )
  ) {
    return true;
  }
  // Coolie / labour / tractor muster balance queries
  if (
    /(?:coolie|labour|labor|worker|muster|tractor)\s*(?:balance|due|pending|baaki|payable|sheet|bill)|ಕೂಲಿ\s*(?:ಬಾಕಿ|ಲೆಕ್ಕ)|ಟ್ರ್ಯಾಕ್ಟರ್\s*(?:ಬಾಕಿ|ಲೆಕ್ಕ)|కూలీ\s*బాకీ|கூலி\s*நிலுவை|കൂലി\s*ബാക്കി|मज़दूर\s*(?:बकाया|हिसाब)|ट्रैक्टर\s*(?:बकाया|हिसाब)/i.test(
      lower
    )
  ) {
    return true;
  }
  // Borewell / 3-phase pump start/stop/status queries
  if (
    /(?:start|stop|on|off|check)\s+(?:the\s+)?(?:borewell|bore\s*well|pump|motor)|ಬೋರ್‌ವೆಲ್|ಬೋರ್\s*ವೆಲ್|ಪಂಪ್\s*(?:ಆನ್|ಆಫ್|ಚಾಲು|ನಿಲ್ಲಿಸು)|బోర్‌వెల్|పంప్\s*(?:ఆన్|ఆఫ్)|ஆழ்துளை|பம்ப்\s*(?:ஆன்|ஆஃப்)|ബോർവെൽ|പമ്പ്\s*(?:ഓൺ|ഓഫ്)|बोरवेल|पंप\s*(?:चालू|बंद)/i.test(
      lower
    )
  ) {
    return true;
  }
  return false;
}

function detectTankChemicalsInQuery(query: string): TankChemicalId[] {
  const lower = query.toLowerCase();
  const found: TankChemicalId[] = [];
  if (/copper|bordeaux|coc\b|ಕಾಪರ್|ಬೋರ್ಡೋ|కాపర్|காப்பர்|കോപ്പർ|कॉपर/i.test(lower)) found.push('copper');
  if (/sulphur|sulfur|ಗಂಧಕ|ಸಲ್ಫರ್|సల్ఫర్|சல்பர்|സൾഫർ|सल्फर/i.test(lower)) found.push('sulphur');
  if (/neem|azadirachtin|ಬೇವಿನ|వేప|வேப்|വേപ്പ്|नीम/i.test(lower)) found.push('neem_oil');
  if (/mancozeb|carbendazim|bavistin|saaf|ಮ್ಯಾಂಕೋಜೆಬ್|మాంకోజెబ్|மேன்கோசெப்|മാങ്കോസെബ്|मैंकोज़ेब/i.test(lower))
    found.push('mancozeb');
  if (/npk|19-19-19|0-52-34|phosphate|ಫಾಸ್ಫೇಟ್|ఎన్‌పికె|என்பிகே|एनपीके/i.test(lower))
    found.push('npk_soluble');
  if (/calcium|boron|ಕ್ಯಾಲ್ಸಿಯಂ|కాల్షియం|கால்சியம்|കാൽസ്യം|कैल्शियम/i.test(lower))
    found.push('calcium_nitrate');
  if (/trichoderma|pseudomonas|bio|ಟ್ರೈಕೋಡರ್ಮಾ|ట్రైకోడెర్మా|டிரைக்கோடெர்மா|ട്രൈക്കോഡെർമ|ट्राइकोडर्मा/i.test(lower))
    found.push('bio_trichoderma');
  if (/imida|chlorpyrifos|insecticide|lambda|ಕೀಟನಾಶಕ|పురుగుమందు|பூச்சிக்கொல்லி|കീടനാശിനി|कीटनाशक/i.test(lower))
    found.push('insecticide');
  if (/humic|seaweed|tonic|ಹ್ಯೂಮಿಕ್|హ్యూమిక్|ஹியூமிக்|ഹ്യൂമിക്|ह्यूमिक/i.test(lower))
    found.push('humic_tonic');
  if (/sticker|spreader|ಸ್ಟಿಕ್ಕರ್|స్టిక్కర్|ஸ்டிக்கர்|സ്റ്റിക്കർ|स्टिकर/i.test(lower))
    found.push('sticker');
  return found;
}

export async function handleFarmDiaryProVaaniQuery(
  query: string,
  lang: VaaniLang,
  ledgerCtx?: VaaniLedgerContext,
  userLocation: VaaniLocation = DEFAULT_VAANI_LOCATION,
  skipMutation: boolean = false
): Promise<VaaniReply> {
  const ui = getFarmDiaryProStrings(lang);
  const lower = query.toLowerCase();
  const db: SQLite.SQLiteDatabase | null = ledgerCtx?.db ?? null;
  const ownerId = ledgerCtx?.ownerId ?? null;
  const workspaceId = ledgerCtx?.workspaceId ?? 'default';

  // 1. Tank-Mix Guard query
  const detectedChems = detectTankChemicalsInQuery(query);
  if (
    detectedChems.length >= 2 ||
    /tank[\s-]*mix|ಟ್ಯಾಂಕ್[\s-]*ಮಿಕ್ಸ್|ట్యాంక్[\s-]*మిక్స్|டேங்க்[\s-]*மிக்ஸ்|ടാങ്ക്[\s-]*മിക്സ്|टैंक[\s-]*मिक्स/i.test(
      lower
    )
  ) {
    const chemsToCheck: TankChemicalId[] =
      detectedChems.length >= 2 ? detectedChems : ['copper', 'npk_soluble'];
    const weather = await fetchLiveWeather({ userLocation }).catch(() => null);
    const result = checkTankMixCompatibility(chemsToCheck, lang, weather?.tempC);
    const chemNames = chemsToCheck.map((id) => ui.chemLabels[id]).join(' + ');
    const text = `${ui.tankMixModalTitle} (${chemNames})\n${result.verdictLabel}\n${
      result.warnings.length > 0 ? result.warnings.join('\n') : ui.verdictSafeDesc
    }\n\n${ui.walesHeading}:\n${result.walesSteps.join('\n')}`;
    return {
      intent: 'farm_diary_pro',
      text,
      spokenText: `${chemNames}. ${result.spokenAdvice}`,
      sources: [],
      trustBadge: 'calculator',
    };
  }

  // 2. Live Spray-Wind Window query
  if (
    /spray\s*window|safe\s+to\s+spray|ಸ್ಪ್ರೇ\s*ವಿಂಡೋ|ಸಿಂಪಡಣೆ\s*ಸಮಯ|పిచికారీ\s*సమయం|தெளிப்பு\s*நேரம்|സ്പ്രേ\s*സമയം|छिड़काव\s*(?:का\s*)?समय/i.test(
      lower
    )
  ) {
    const win = await evaluateLiveSprayWindow(userLocation, lang);
    const text = `${ui.sprayGuardTitle} (${win.locationLabel})\n${win.label}\n${ui.windLabel}: ${win.windKmh} km/h · ${ui.tempLabel}: ${win.tempC}°C · ${ui.rain6hLabel}: ${win.rainProbNext6h}%\n${win.advice}`;
    return {
      intent: 'farm_diary_pro',
      text,
      spokenText: win.spokenVerdict,
      sources: [],
      trustBadge: win.isOfflineCache ? 'offline_cache' : 'live_api',
    };
  }

  // 3. Borewell Pump Start / Stop / Status query
  if (
    /borewell|bore\s*well|pump|motor|ಬೋರ್‌ವೆಲ್|ಬೋರ್\s*ವೆಲ್|ಪಂಪ್|బోర్‌వెల్|పంప్|ஆழ்துளை|பம்ப்|ബോർവെൽ|പമ്പ്|बोरवेल|पंप/i.test(
      lower
    )
  ) {
    if (!db) {
      return {
        intent: 'farm_diary_pro',
        text: `${ui.pumpTitle}: ${ui.noPumpRunsYet}`,
        spokenText: ui.noPumpRunsYet,
        sources: [],
        trustBadge: 'local_ledger',
      };
    }
    const wantsStart =
      /\b(?:start|on|turn\s+on)\b|ಆನ್|ಚಾಲು|ఆన్|ஆன்|ഓൺ|चालू/i.test(lower);
    const wantsStop =
      /\b(?:stop|off|turn\s+off)\b|ಆಫ್|ನಿಲ್ಲಿಸು|ఆఫ్|ஆஃப்|ഓഫ്|बंद/i.test(lower);
    const plotMatch = /plot\s*([a-z0-9_-]+)/i.exec(query);
    const plotName = plotMatch ? `Plot ${plotMatch[1]}` : 'Plot 1';

    if (wantsStart && !skipMutation) {
      const started = await startPumpSession(db, { plotName }, ownerId, workspaceId);
      const msg = `${ui.pumpRunningBadge} — ${started.plotName}.`;
      return {
        intent: 'farm_diary_pro',
        text: `${ui.pumpTitle}: ${msg}`,
        spokenText: msg,
        sources: [],
        trustBadge: 'local_ledger',
      };
    }
    if (wantsStop && !skipMutation) {
      const active = await getActivePumpSession(db, ownerId, workspaceId);
      if (active) {
        const stopped = await stopPumpSession(db, active.id, { stoppedDueToDryRun: false }, ownerId, workspaceId);
        const msg = `${ui.pumpIdleBadge} — ${active.plotName} (${stopped?.durationMinutes ?? 1} ${ui.minutesShort}).`;
        return {
          intent: 'farm_diary_pro',
          text: `${ui.pumpTitle}: ${msg}`,
          spokenText: msg,
          sources: [],
          trustBadge: 'local_ledger',
        };
      }
    }
    const [active, logs] = await Promise.all([
      getActivePumpSession(db, ownerId, workspaceId),
      listRecentPumpLogs(db, ownerId, workspaceId, 20),
    ]);
    const dropoff = detectBorewellDropoff(logs);
    const statusLine = active
      ? `${ui.pumpRunningBadge}: ${active.plotName} (${formatPumpElapsedHhmmss(active.startedAt)})`
      : logs.length > 0
        ? `${ui.pumpIdleBadge} · ${logs[0].plotName}: ${logs[0].durationMinutes} ${ui.minutesShort}`
        : ui.noPumpRunsYet;
    const dropLine = dropoff.hasDropoff
      ? `\n${ui.borewellDropoffAlert.replace('{pct}', String(dropoff.dropPct))}`
      : '';
    const full = `${ui.pumpTitle}\n${statusLine}${dropLine}`;
    return {
      intent: 'farm_diary_pro',
      text: full,
      spokenText: `${statusLine}. ${dropoff.hasDropoff ? ui.borewellDropoffAlert.replace('{pct}', String(dropoff.dropPct)) : ''}`,
      sources: [],
      trustBadge: 'local_ledger',
    };
  }

  // 4. Coolie / Tractor Muster Balance query
  if (
    /coolie|labour|labor|worker|muster|tractor|ಕೂಲಿ|ಟ್ರ್ಯಾಕ್ಟರ್|కూలీ|கூலி|കൂലി|मज़दूर|ट्रैक्टर/i.test(
      lower
    )
  ) {
    if (!db) {
      return {
        intent: 'farm_diary_pro',
        text: `${ui.musterTitle}: ${ui.noMusterYet}`,
        spokenText: ui.noMusterYet,
        sources: [],
        trustBadge: 'local_ledger',
      };
    }
    const entries = await listMusterEntries(db, ownerId, workspaceId, 200);
    const people = getMusterSummaryByPerson(entries).filter((p) => p.netPayable > 0);
    const totalPending = round2(people.reduce((s, p) => s + p.netPayable, 0));
    if (people.length === 0) {
      return {
        intent: 'farm_diary_pro',
        text: `${ui.musterTitle}: ${formatINR(0)} (${ui.settledBadge}).`,
        spokenText: `${ui.musterTitle}: ${formatINR(0)}.`,
        sources: [],
        trustBadge: 'local_ledger',
      };
    }
    const topLines = people
      .slice(0, 4)
      .map((p) => `• ${p.workerOrOwnerName}: ${formatINR(p.netPayable)}`)
      .join('\n');
    const summaryText = `${ui.musterTitle} — ${ui.musterUnpaidLabel}: ${formatINR(totalPending)} (${people.length} ${ui.musterWorkersLabel})\n${topLines}`;
    const spoken = `${ui.musterTitle}: ${ui.musterUnpaidLabel} ${formatINR(totalPending)}, ${people.length} ${ui.musterWorkersLabel}. ${people[0].workerOrOwnerName} ${formatINR(people[0].netPayable)}.`;
    return {
      intent: 'farm_diary_pro',
      text: summaryText,
      spokenText: spoken,
      sources: [],
      trustBadge: 'local_ledger',
    };
  }

  // 5. Break-Even Cost/kg query
  if (!db) {
    return {
      intent: 'farm_diary_pro',
      text: `${ui.breakEvenTitle}: ${ui.breakEvenEmptyHint}`,
      spokenText: ui.breakEvenEmptyHint,
      sources: [],
      trustBadge: 'local_ledger',
    };
  }
  const summaries = await computeCropBreakEvenSummary(db, ownerId, workspaceId);
  if (summaries.length === 0) {
    return {
      intent: 'farm_diary_pro',
      text: `${ui.breakEvenTitle}: ${ui.breakEvenEmptyHint}`,
      spokenText: ui.breakEvenEmptyHint,
      sources: [],
      trustBadge: 'local_ledger',
    };
  }
  const matched =
    summaries.find((s) => lower.includes(s.target.cropName.toLowerCase())) ?? summaries[0];
  const comp = await compareBreakEvenWithMandi(matched, userLocation, lang);
  const text =
    `${ui.breakEvenTitle} — ${comp.cropDisplayName}\n` +
    `${ui.costPerKgLabel}: ${formatINR(comp.costPerKg)} (${ui.totalSpentLabel} ${formatINR(matched.totalCost)} / ${matched.expectedYieldKg} kg)` +
    (comp.mandiRatePerKg != null
      ? `\n${ui.mandiRateLabel}: ${formatINR(comp.mandiRatePerKg)} (${comp.marketLabel || ''})\n${ui.marginLabel}: ${comp.marginPerKg != null && comp.marginPerKg >= 0 ? '+' : ''}${formatINR(comp.marginPerKg ?? 0)}`
      : '');
  return {
    intent: 'farm_diary_pro',
    text,
    spokenText: comp.spokenVerdict,
    sources: [],
    trustBadge: comp.isLiveMandi ? 'agmarknet_live' : 'local_ledger',
  };
}
