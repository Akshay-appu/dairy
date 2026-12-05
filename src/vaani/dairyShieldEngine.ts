import * as SQLite from 'expo-sqlite';
import {
  addDairyWeightLog,
  addMilkPour,
  DEFAULT_GOVT_SUBSIDY_PER_LITRE,
  listDairyCows,
  listMilkPours,
  loadDairyPrefs,
  startDairyChillSession,
  upsertDairyCow,
  type DairyChillSessionRecord,
  type DairyCowRecord,
  type DairySpecies,
  type DairyWeightLogRecord,
  type MilkPourRecord,
  type MilkShift,
} from '../db/dairyShieldRepo';
import { listFinanceEntries } from '../db/financeRepo';
import type { FinanceEntry } from '../db/schema';
import { normalizeIndicDigits } from '../utils/billing';
import { formatINR, todayDateString } from '../utils/format';
import {
  computeChillCountdownState,
  computeLactationStaggerForecast,
  computeSafeChillMinutes,
  computeSchaefferWeight,
  evaluateGreenGuardFodder,
  fetchRecentRainfallContext,
  scheduleChillClockWarning,
  type GreenGuardFodderType,
} from './dairyCareSuite';
import { getDairyCareStrings, getDairyUiStrings } from './dairyShieldI18n';
import type { VaaniLedgerContext } from './localLedgerService';
import type {
  SuggestedCowAlert,
  SuggestedCowWeight,
  SuggestedMilkPour,
  VaaniLang,
  VaaniLocation,
  VaaniReply,
} from './types';
import { fetchLiveWeather, type WeatherSummary } from './weatherService';

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function addDaysToYmd(baseYmd: string, days: number): string {
  const parts = baseYmd.trim().split('-').map(Number);
  const dt =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const a = fromYmd.trim().split('-').map(Number);
  const b = toYmd.trim().split('-').map(Number);
  if (a.length !== 3 || b.length !== 3) return 0;
  const dtA = new Date(a[0], a[1] - 1, a[2]);
  const dtB = new Date(b[0], b[1] - 1, b[2]);
  return Math.round((dtB.getTime() - dtA.getTime()) / (24 * 60 * 60 * 1000));
}

// --- 1. Live THI Heat-Stress Meter & Richmond SNF Calibration ---

export function computeThi(tempC: number, humidityPct: number): number {
  const t = Number.isFinite(tempC) ? tempC : 28;
  const rh = Math.max(0, Math.min(100, Number.isFinite(humidityPct) ? humidityPct : 60));
  return round1(0.8 * t + (rh / 100) * (t - 14.4) + 46.4);
}

export interface DairyHeatStressResult {
  thi: number;
  tempC: number;
  humidityPct: number;
  severity: 'comfort' | 'caution' | 'alert' | 'severe';
  isHeatStressAlert: boolean;
  badgeLabel: string;
  headline: string;
  advice: string;
}

export function evaluateDairyHeatStress(
  tempC: number,
  humidityPct: number,
  lang: VaaniLang
): DairyHeatStressResult {
  const ui = getDairyUiStrings(lang);
  const thi = computeThi(tempC, humidityPct);

  if (thi >= 84) {
    return {
      thi,
      tempC,
      humidityPct,
      severity: 'severe',
      isHeatStressAlert: true,
      badgeLabel: ui.thiSevereLabel,
      headline: ui.thiHeatStressHeadline,
      advice: ui.thiHeatStressAdvice,
    };
  }
  if (thi >= 78) {
    return {
      thi,
      tempC,
      humidityPct,
      severity: 'alert',
      isHeatStressAlert: true,
      badgeLabel: ui.thiAlertLabel,
      headline: ui.thiHeatStressHeadline,
      advice: ui.thiHeatStressAdvice,
    };
  }
  if (thi >= 72) {
    return {
      thi,
      tempC,
      humidityPct,
      severity: 'caution',
      isHeatStressAlert: false,
      badgeLabel: ui.thiCautionLabel,
      headline: `${ui.thiCautionLabel} (THI ${thi})`,
      advice: ui.thiCautionAdvice,
    };
  }
  return {
    thi,
    tempC,
    humidityPct,
    severity: 'comfort',
    isHeatStressAlert: false,
    badgeLabel: ui.thiComfortLabel,
    headline: `${ui.thiComfortLabel} (THI ${thi})`,
    advice: ui.thiComfortAdvice,
  };
}

export function computeRichmondSnf(clr: number, fat: number): number | null {
  if (!Number.isFinite(clr) || clr <= 0 || !Number.isFinite(fat) || fat <= 0) {
    return null;
  }
  return round2(clr / 4 + 0.21 * fat + 0.36);
}

export interface MilkSlipDiagnosis {
  severity: 'good' | 'caution' | 'alert';
  headline: string;
  tips: string[];
  expectedRichmondSnf: number | null;
  richmondGap: number | null;
  hasRichmondMismatch: boolean;
  lowFat: boolean;
  lowSnf: boolean;
  heatStressAlert: boolean;
  spokenSummary: string;
}

export function diagnoseMilkSlip(params: {
  fat: number;
  snf: number;
  clr: number;
  animalType?: DairySpecies;
  thi?: number | null;
  tempC?: number | null;
  humidityPct?: number | null;
  lang: VaaniLang;
}): MilkSlipDiagnosis {
  const { fat, snf, clr, animalType = 'cow', lang } = params;
  const ui = getDairyUiStrings(lang);
  const fatThreshold = animalType === 'buffalo' ? 5.5 : 3.5;
  const lowFat = fat > 0 && fat < fatThreshold;
  const lowSnf = snf > 0 && snf < 8.5;

  const expectedRichmondSnf = computeRichmondSnf(clr, fat);
  const richmondGap =
    expectedRichmondSnf !== null && snf > 0 ? round2(Math.abs(snf - expectedRichmondSnf)) : null;
  const hasRichmondMismatch = richmondGap !== null && richmondGap >= 0.45;

  const thi =
    typeof params.thi === 'number' && Number.isFinite(params.thi)
      ? params.thi
      : typeof params.tempC === 'number' && typeof params.humidityPct === 'number'
        ? computeThi(params.tempC, params.humidityPct)
        : null;
  const heatStressAlert = thi !== null && thi >= 78;

  const tips: string[] = [];
  if (heatStressAlert) {
    tips.push(ui.thiHeatStressAdvice);
  }
  if (lowFat) {
    tips.push(ui.fatRationAdvice);
  }
  if (lowSnf) {
    tips.push(ui.snfRationAdvice);
  }
  if (hasRichmondMismatch) {
    tips.push(ui.richmondMismatchText);
  }
  if (tips.length === 0) {
    tips.push(ui.balancedRationAdvice);
  }

  let severity: 'good' | 'caution' | 'alert' = 'good';
  let headline = ui.fatGoodHeadline;
  if (heatStressAlert && (lowFat || lowSnf)) {
    severity = 'alert';
    headline = ui.thiHeatStressHeadline;
  } else if (lowFat) {
    severity = 'alert';
    headline = ui.fatLowHeadline;
  } else if (heatStressAlert) {
    severity = 'alert';
    headline = ui.thiHeatStressHeadline;
  } else if (lowSnf) {
    severity = 'caution';
    headline = ui.snfLowHeadline;
  } else if (hasRichmondMismatch) {
    severity = 'caution';
    headline = ui.richmondTitle;
  }

  const spokenSummary = `${headline}. ${tips.join(' ')}`;
  return {
    severity,
    headline,
    tips,
    expectedRichmondSnf,
    richmondGap,
    hasRichmondMismatch,
    lowFat,
    lowSnf,
    heatStressAlert,
    spokenSummary,
  };
}

// --- 2. True Dairy Profit & Ksheera Dhare / Govt Incentive Calculator ---

const DAIRY_EXPENSE_KEYWORDS_RE =
  /\b(dairy|cattle|cow|buffalo|milk|fodder|feed|concentrate|silage|straw|hay|mineral|vet|veterinary|doctor|medicine|mastitis|pashu|mevu|hindi|bhoosa|bhusa|khal|chara|dan[ae]|dcs|amcs)\b|ಹಾಲು|ಹಸು|ಎಮ್ಮೆ|ಮೇವು|ಹಿಂಡಿ|ಪಶು|ಬೂಸಾ|పాలు|ఆవు|గేదె|దాణా|మేత|பால்|பசு|எருமை|தீவனம்|പാൽ|പശു|തീറ്റ|दूध|गाय|भैंस|चारा|दाना|खल|पशु/i;

export interface MonthlyDairyProfitSummary {
  yearMonth: string;
  poursCount: number;
  totalLitres: number;
  avgFat: number;
  avgSnf: number;
  avgClr: number;
  totalMilkPayout: number;
  subsidyPerLitre: number;
  expectedGovtIncentive: number;
  dairyExpenses: number;
  dairyExpenseEntriesCount: number;
  takeHomeDairyProfit: number;
  unsyncedAmcsCount: number;
  unsyncedAmcsLitres: number;
}

export function isDairyFinanceExpense(entry: FinanceEntry): boolean {
  if (entry.type !== 'expense') return false;
  const hay = `${entry.category || ''} ${entry.notes || ''}`.toLowerCase();
  return DAIRY_EXPENSE_KEYWORDS_RE.test(hay);
}

export function computeMonthlyDairyProfit(params: {
  pours: MilkPourRecord[];
  financeEntries: FinanceEntry[];
  yearMonth: string; // YYYY-MM
  subsidyPerLitre?: number;
}): MonthlyDairyProfitSummary {
  const ym = params.yearMonth.slice(0, 7);
  const subsidyRate =
    typeof params.subsidyPerLitre === 'number' && Number.isFinite(params.subsidyPerLitre)
      ? Math.max(0, round2(params.subsidyPerLitre))
      : DEFAULT_GOVT_SUBSIDY_PER_LITRE;

  const monthPours = params.pours.filter((p) => p.pourDate.startsWith(ym));
  let totalLitres = 0;
  let totalMilkPayout = 0;
  let fatWeightedSum = 0;
  let fatLitreSum = 0;
  let snfWeightedSum = 0;
  let snfLitreSum = 0;
  let clrWeightedSum = 0;
  let clrLitreSum = 0;
  let unsyncedAmcsCount = 0;
  let unsyncedAmcsLitres = 0;

  for (const p of monthPours) {
    totalLitres += p.litres;
    totalMilkPayout += p.totalAmount;
    if (p.fat > 0) {
      fatWeightedSum += p.fat * p.litres;
      fatLitreSum += p.litres;
    }
    if (p.snf > 0) {
      snfWeightedSum += p.snf * p.litres;
      snfLitreSum += p.litres;
    }
    if (p.clr > 0) {
      clrWeightedSum += p.clr * p.litres;
      clrLitreSum += p.litres;
    }
    if (!p.amcsSynced) {
      unsyncedAmcsCount += 1;
      unsyncedAmcsLitres += p.litres;
    }
  }

  const dairyMonthExpenses = params.financeEntries.filter(
    (e) => e.date.startsWith(ym) && isDairyFinanceExpense(e)
  );
  const dairyExpenses = round2(
    dairyMonthExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0)
  );

  const safeLitres = round2(totalLitres);
  const safePayout = round2(totalMilkPayout);
  const expectedGovtIncentive = round2(safeLitres * subsidyRate);
  const takeHomeDairyProfit = round2(safePayout + expectedGovtIncentive - dairyExpenses);

  return {
    yearMonth: ym,
    poursCount: monthPours.length,
    totalLitres: safeLitres,
    avgFat: fatLitreSum > 0 ? round2(fatWeightedSum / fatLitreSum) : 0,
    avgSnf: snfLitreSum > 0 ? round2(snfWeightedSum / snfLitreSum) : 0,
    avgClr: clrLitreSum > 0 ? round1(clrWeightedSum / clrLitreSum) : 0,
    totalMilkPayout: safePayout,
    subsidyPerLitre: subsidyRate,
    expectedGovtIncentive,
    dairyExpenses,
    dairyExpenseEntriesCount: dairyMonthExpenses.length,
    takeHomeDairyProfit,
    unsyncedAmcsCount,
    unsyncedAmcsLitres: round2(unsyncedAmcsLitres),
  };
}

// --- 3. Cow Breeding Radar & Antibiotic Withdrawal Guard ---

export interface CowBreedingMilestones {
  baseDate: string;
  repeatHeatStartDate: string; // Day 19
  repeatHeatPeakDate: string; // Day 21
  repeatHeatDaysLeft: number;
  pregnancyCheckDate: string; // Day 60
  pregnancyCheckDaysLeft: number;
  dryOffDate: string; // Day 210
  dryOffDaysLeft: number;
  calvingPrepDate: string; // Day 275
  calvingPrepDaysLeft: number;
}

export function computeCowBreedingRadar(
  cow: Pick<DairyCowRecord, 'lastAiDate' | 'lastHeatDate'>,
  todayYmd: string = todayDateString()
): CowBreedingMilestones | null {
  const baseDate = cow.lastAiDate?.trim() || cow.lastHeatDate?.trim() || '';
  if (!baseDate) return null;

  const repeatHeatStartDate = addDaysToYmd(baseDate, 19);
  const repeatHeatPeakDate = addDaysToYmd(baseDate, 21);
  const pregnancyCheckDate = addDaysToYmd(baseDate, 60);
  const dryOffDate = addDaysToYmd(baseDate, 210);
  const calvingPrepDate = addDaysToYmd(baseDate, 275);

  return {
    baseDate,
    repeatHeatStartDate,
    repeatHeatPeakDate,
    repeatHeatDaysLeft: diffDaysYmd(todayYmd, repeatHeatPeakDate),
    pregnancyCheckDate,
    pregnancyCheckDaysLeft: diffDaysYmd(todayYmd, pregnancyCheckDate),
    dryOffDate,
    dryOffDaysLeft: diffDaysYmd(todayYmd, dryOffDate),
    calvingPrepDate,
    calvingPrepDaysLeft: diffDaysYmd(todayYmd, calvingPrepDate),
  };
}

export interface ActiveWithdrawalCow {
  cow: DairyCowRecord;
  untilDate: string;
  daysRemaining: number;
}

export function getActiveWithdrawalCows(
  cows: DairyCowRecord[],
  todayYmd: string = todayDateString()
): ActiveWithdrawalCow[] {
  return cows
    .filter((c) => Boolean(c.withdrawalUntilDate && c.withdrawalUntilDate >= todayYmd))
    .map((cow) => ({
      cow,
      untilDate: cow.withdrawalUntilDate!,
      daysRemaining: Math.max(0, diffDaysYmd(todayYmd, cow.withdrawalUntilDate!)),
    }))
    .sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function buildWithdrawalWarningText(
  activeLocks: ActiveWithdrawalCow[],
  lang: VaaniLang
): string {
  if (activeLocks.length === 0) return '';
  const ui = getDairyUiStrings(lang);
  const parts = activeLocks.map((lock) => {
    const med = lock.cow.withdrawalMedicine ? ` (${lock.cow.withdrawalMedicine})` : '';
    return `${lock.cow.name}${med} — ${ui.withdrawalLockUntil} ${lock.untilDate}`;
  });
  return `${ui.withdrawalLockTitle}: ${parts.join('; ')}.`;
}

// --- 4. WhatsApp Slips (AMCS Dispute Proof & Local Vet Brief) ---

export function buildAmcsDisputeSlip(params: {
  farmerName?: string;
  societyName?: string;
  pendingPours: MilkPourRecord[];
  lang: VaaniLang;
}): string {
  const { farmerName = '', societyName = '', pendingPours, lang } = params;
  const ui = getDairyUiStrings(lang);
  const totalLitres = round2(pendingPours.reduce((s, p) => s + p.litres, 0));
  const totalAmt = round2(pendingPours.reduce((s, p) => s + p.totalAmount, 0));

  const headerByLang: Record<VaaniLang, string> = {
    'en-IN': 'BS VAANI DAIRY SHIELD — AMCS / DCS SHIFT RECONCILIATION PROOF',
    'kn-IN': 'ಬಿಎಸ್ ವಾಣಿ ಡೈರಿ ಶೀಲ್ಡ್ — AMCS / DCS ಹಾಲು ಪೌರ್ ಪರಿಶೀಲನೆ ಪುರಾವೆ',
    'kn-en': 'BS VAANI DAIRY SHIELD — AMCS / DCS SHIFT PROOF SLIP',
    'te-IN': 'బిఎస్ వాణి డైరీ షీల్డ్ — AMCS / DCS పాల లెక్క రుజువు స్లిప్',
    'ta-IN': 'பிஎஸ் வாணி டெய்ரி ஷீல்ட் — AMCS / DCS பால் பதிவு ஆதார சீட்டு',
    'ml-IN': 'ബിഎസ് വാണി ഡയറി ഷീൽഡ് — AMCS / DCS പാൽ കണക്ക് തെളിവ് സ്ലിപ്പ്',
    'hi-IN': 'बीएस वाणी डेयरी शील्ड — AMCS / DCS दूध शिफ्ट मिलान प्रमाण पर्ची',
  };

  const footerByLang: Record<VaaniLang, string> = {
    'en-IN': 'Kindly verify and sync these farmer passbook entries in AMCS.',
    'kn-IN': 'ದಯವಿಟ್ಟು ಈ ರೈತರ ಪಾಸ್‌ಬುಕ್ ದಾಖಲೆಗಳನ್ನು AMCS ನಲ್ಲಿ ಪರಿಶೀಲಿಸಿ ಸಿಂಕ್ ಮಾಡಿ.',
    'kn-en': 'Dayavittu ee farmer passbook entries na AMCS nalli verify maadi sync maadi.',
    'te-IN': 'దయచేసి ఈ రైతు పాస్‌బుక్ ఎంట్రీలను AMCS లో సరిచూసి సింక్ చేయండి.',
    'ta-IN': 'தயவுசெய்து இந்த விவசாயி பாஸ்புக் பதிவுகளை AMCS-இல் சரிபார்த்து இணைக்கவும்.',
    'ml-IN': 'ദയവായി ഈ കർഷക പാസ്‌ബുക്ക് രേഖകൾ AMCS-ൽ പരിശോധിച്ച് സിങ്ക് ചെയ്യുക.',
    'hi-IN': 'कृपया इन किसान पासबुक प्रविष्टियों को AMCS में जाँचकर सिंक करें।',
  };

  const lines: string[] = [headerByLang[lang]];
  if (farmerName.trim()) lines.push(farmerName.trim());
  if (societyName.trim()) lines.push(societyName.trim());
  lines.push('');

  pendingPours.slice(0, 20).forEach((p, idx) => {
    const shiftLbl = p.shift === 'evening' ? ui.shiftEvening : ui.shiftMorning;
    const qa = [
      p.fat > 0 ? `FAT ${p.fat}%` : '',
      p.snf > 0 ? `SNF ${p.snf}%` : '',
      p.clr > 0 ? `CLR ${p.clr}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    lines.push(
      `${idx + 1}. ${p.pourDate} (${shiftLbl}) — ${p.litres} L${qa ? ` · ${qa}` : ''} · ${formatINR(p.totalAmount)}`
    );
  });

  lines.push('');
  lines.push(`${ui.totalQtyLabel}: ${totalLitres} L | ${ui.milkPayoutLabel}: ${formatINR(totalAmt)}`);
  lines.push(footerByLang[lang]);
  return lines.join('\n');
}

export function buildDairyVetBriefSlip(params: {
  farmerName?: string;
  locationLabel?: string;
  pours: MilkPourRecord[];
  cows: DairyCowRecord[];
  weather?: Pick<WeatherSummary, 'tempC' | 'humidity'> | null;
  lang: VaaniLang;
}): string {
  const { farmerName = '', locationLabel = '', pours, cows, weather, lang } = params;
  const ui = getDairyUiStrings(lang);
  const today = todayDateString();
  const sevenDaysAgo = addDaysToYmd(today, -6);

  const recentPours = pours.filter((p) => p.pourDate >= sevenDaysAgo);
  const total7dLitres = round2(recentPours.reduce((s, p) => s + p.litres, 0));
  const avg7dFat =
    recentPours.filter((p) => p.fat > 0).length > 0
      ? round2(
          recentPours.filter((p) => p.fat > 0).reduce((s, p) => s + p.fat, 0) /
            recentPours.filter((p) => p.fat > 0).length
        )
      : 0;
  const avg7dSnf =
    recentPours.filter((p) => p.snf > 0).length > 0
      ? round2(
          recentPours.filter((p) => p.snf > 0).reduce((s, p) => s + p.snf, 0) /
            recentPours.filter((p) => p.snf > 0).length
        )
      : 0;

  const thi = weather ? computeThi(weather.tempC, weather.humidity) : null;
  const activeLocks = getActiveWithdrawalCows(cows, today);

  const headerByLang: Record<VaaniLang, string> = {
    'en-IN': 'BS VAANI DAIRY SHIELD — 7-DAY VETERINARY BRIEF',
    'kn-IN': 'ಬಿಎಸ್ ವಾಣಿ ಡೈರಿ ಶೀಲ್ಡ್ — 7 ದಿನದ ಪಶು ವೈದ್ಯ ವರದಿ',
    'kn-en': 'BS VAANI DAIRY SHIELD — 7-DAY VET BRIEF',
    'te-IN': 'బిఎస్ వాణి డైరీ షీల్డ్ — 7 రోజుల పశు వైద్య నివేదిక',
    'ta-IN': 'பிஎஸ் வாணி டெய்ரி ஷீல்ட் — 7 நாள் கால்நடை மருத்துவர் குறிப்பு',
    'ml-IN': 'ബിഎസ് വാണി ഡയറി ഷീൽഡ് — 7 ദിവസത്തെ വെറ്ററിനറി റിപ്പോർട്ട്',
    'hi-IN': 'बीएस वाणी डेयरी शील्ड — 7 दिवसीय पशु चिकित्सा रिपोर्ट',
  };

  const lines: string[] = [headerByLang[lang]];
  const meta = [farmerName.trim(), locationLabel.trim(), today].filter(Boolean).join(' · ');
  if (meta) lines.push(meta);
  lines.push('');

  lines.push(
    `7d: ${total7dLitres} L (${recentPours.length} pours) | ${ui.avgFatLabel}: ${avg7dFat}% | ${ui.avgSnfLabel}: ${avg7dSnf}%`
  );
  if (thi !== null && weather) {
    lines.push(`THI: ${thi} (${weather.tempC}°C, ${weather.humidity}%)`);
  }

  if (activeLocks.length > 0) {
    lines.push('');
    lines.push(buildWithdrawalWarningText(activeLocks, lang));
  }

  if (cows.length > 0) {
    lines.push('');
    cows.slice(0, 10).forEach((cow, idx) => {
      const radar = computeCowBreedingRadar(cow, today);
      const spec = cow.species === 'buffalo' ? ui.speciesBuffalo : ui.speciesCow;
      const details: string[] = [];
      if (cow.breed) details.push(cow.breed);
      if (radar) {
        details.push(`${ui.repeatHeatLabel}: ${radar.repeatHeatPeakDate}`);
        details.push(`${ui.calvingPrepLabel}: ${radar.calvingPrepDate}`);
      }
      if (cow.withdrawalUntilDate && cow.withdrawalUntilDate >= today) {
        details.push(`${ui.withdrawalLockUntil} ${cow.withdrawalUntilDate}`);
      }
      lines.push(`${idx + 1}. ${cow.name} (${spec})${details.length ? ` — ${details.join(' | ')}` : ''}`);
    });
  }

  return lines.join('\n');
}

// --- 5. Multilingual Voice Parser (`parseDairyVoiceCommand`) ---

export type DairyVoiceCommand =
  | {
      kind: 'log_pour';
      shift: MilkShift;
      animalType: DairySpecies;
      litres: number;
      fat: number;
      snf: number;
      clr: number;
      ratePerLitre: number;
      totalAmount: number;
    }
  | {
      kind: 'cow_withdrawal';
      cowName: string;
      species: DairySpecies;
      withdrawalDays: number;
      medicineName: string;
    }
  | {
      kind: 'cow_ai_heat';
      cowName: string;
      species: DairySpecies;
      eventDate: string;
    }
  | { kind: 'check_cow_heat' }
  | { kind: 'audit_quality' }
  | { kind: 'monthly_profit' }
  | { kind: 'amcs_pending' }
  | { kind: 'start_chill_clock' }
  | { kind: 'green_guard'; fodderType: GreenGuardFodderType }
  | {
      kind: 'cow_weight';
      cowName: string;
      animalType: DairySpecies;
      girthValue: number;
      lengthValue: number;
      unit: 'in' | 'cm';
    }
  | { kind: 'lactation_stagger' }
  | { kind: 'dung_check' }
  | { kind: 'open_modal'; tab?: 'today' | 'monthly' | 'cows' | 'doctor' | 'care' | 'forecast' };

const DAIRY_SIGNAL_RE =
  /\b(milk|dairy|amcs|dcs|snf|clr|ksheera\s*dhare|mastitis|calving|dry[- ]?off|dry[- ]?shed|withdrawal|lactometer|richmond|thi|milking|buffalo|cow|heifer|cattle|chill\s*clock|colostrum|gobar|dung\s*score|fodder|jowar|sorghum|lucerne|berseem|bloat|prussic|aflatoxin|groundnut\s*cake|girth|schaeffer|lactation|cow\s*care)\b|ಹಾಲು|ಹಾಲಿನ|ಡೈರಿ|ಕ್ಷೀರಧಾರೆ|ಹಸು|ಎಮ್ಮೆ|ಕೆಚ್ಚಲು|ಫ್ಯಾಟ್|ಸಗಣಿ|ಮೇವು|ಜೋಳ|ಗಿಣ್ಣು|ಕರು|ಚಿಲ್|పాలు|పాల|డైరీ|ఆవు|గేదె|పేడ|మేత|జొన్న|జున్నుపాలు|பால்|டெய்ரி|பசு|எருமை|சாணம்|தீவனம்|சோளம்|சீம்பால்|പാൽ|ഡയറി|പശു|എരുമ|ചാണകം|തീറ്റ|കന്നിപ്പാൽ|दूध|डेयरी|गाय|भैंस|थनैला|फैट|गोबर|चारा|ज्वार|खीस|बछिया|दुहाई/i;

const DAIRY_COW_HEAT_RE =
  /\b(?:cow|buffalo|gauri|lakshmi|cattle)\b.*\b(?:heat|ai|insemination|pregnant|pregnancy|calving|injection|mastitis|withdrawal)\b|\b(?:heat\s+dates?|ai\s+done|mastitis|antibiotic\s+withdrawal|milk\s+withdrawal)\b/i;

export function hasDairyShieldSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`.trim();
  if (DAIRY_COW_HEAT_RE.test(combined)) return true;
  if (!DAIRY_SIGNAL_RE.test(combined)) return false;
  // Avoid hijacking pure crop/vegetable market queries that happen to mention a cow-like word
  if (/\b(tomato|onion|potato|chilli|banana|mango|patti|crate|tempo)\b/i.test(combined) && !/\b(milk|dairy|snf|clr|amcs|mastitis)\b/i.test(combined)) {
    return false;
  }
  return true;
}

function extractNumericAfter(text: string, pattern: RegExp): number {
  const m = pattern.exec(text);
  if (!m) return 0;
  const val = Number((m[1] || '').replace(/,/g, ''));
  return Number.isFinite(val) && val > 0 ? round2(val) : 0;
}

function extractCowName(raw: string): string {
  const clean = raw
    .replace(/\b(cow|buffalo|my|for|add|log|record|save|set|mark|done|today|ai|heat|mastitis|injection|antibiotic|medicine|days?|day|withdrawal|lock|hasu|emme|gaay|bhains)\b/gi, ' ')
    .replace(/\d+/g, ' ')
    .replace(/[,.:;!?-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Gauri';
  const firstWord = clean.split(' ')[0] || 'Gauri';
  return /^[a-z]/.test(firstWord)
    ? firstWord.charAt(0).toUpperCase() + firstWord.slice(1)
    : firstWord;
}

export function parseDairyVoiceCommand(
  rawQuery: string,
  _lang: VaaniLang = 'en-IN'
): DairyVoiceCommand | null {
  const normalizedDigits = normalizeIndicDigits(rawQuery).trim();
  const lower = normalizedDigits.toLowerCase();
  if (!lower) return null;

  // 1. Explicit open Dairy Shield / Cow Care / Dung Score
  if (
    /\b(dung\s*score|gobar\s*score|check\s*dung|check\s*gobar|cow\s*dung|open\s*cow\s*care|cow\s*care\s*suite)\b|ಸಗಣಿ|ಗೋಬರ್|పేడ|గోబర్|சாணம்|கோபர்|ചാണകം|ഗോബർ|गोबर/i.test(
      lower
    )
  ) {
    return { kind: 'dung_check' };
  }

  if (/\b(?:open|show)\s+dairy\s*shield\b|ಡೈರಿ\s*ಶೀಲ್ಡ್\s*ತೆರೆ|డైరీ\s*షీల్డ్|டெய்ரி\s*ஷீல்ட்|ഡയറി\s*ഷീൽഡ്|डेयरी\s*शील्ड\s*खोल/i.test(lower)) {
    return { kind: 'open_modal' };
  }

  const species: DairySpecies =
    /\b(buffalo|bhains|emme|erumai|gedhe|gede)\b|ಎಮ್ಮೆ|గేదె|எருமை|എരുമ|भैंस/i.test(lower)
      ? 'buffalo'
      : 'cow';

  // 1b. Chill-Clock: "Milking finished", "Start chill clock", "Start milk chill clock"
  if (
    /\b(milking\s*(?:finished|done|completed|over)|start\s*(?:milk\s*)?chill\s*clock|chill\s*clock|milk\s*sour|cob\s*test)\b|ಹಾಲು\s*ಕರೆ.*ಮುಗಿ|ಚಿಲ್\s*ಕ್ಲಾಕ್|పాలు\s*పితక.*అయింది|చిల్\s*క్లాక్|பால்\s*கற.*முடி|சில்\s*கிளாக்|കറവ\s*കഴി|ചിൽ\s*ക്ലോക്ക്|दुहाई\s*(?:पूरी|खत्म)|चिल\s*क्लॉक/i.test(
      lower
    )
  ) {
    return { kind: 'start_chill_clock' };
  }

  // 1c. Green-Guard Fodder Poisoning & Bloat Radar
  if (
    /\b(young\s*jowar|jowar|sorghum|fodder\s*safety|fodder\s*check|green\s*guard|prussic|hcn|lucerne|berseem|bloat|aflatoxin|groundnut\s*cake|moldy\s*feed|damp\s*cake)\b|ಎಳೆ\s*ಜೋಳ|ಮೇವು\s*ಸುರಕ್ಷ|ಹೊಟ್ಟೆ\s*ಉಬ್ಬರ|లేత\s*జొన్న|మేత\s*భద్రత|இளம்\s*சோளம்|தீவன\s*பாதுகாப்பு|ഇളം\s*ചോളം|തീറ്റ\s*സുരക്ഷ|कच्ची\s*ज्वार|चारा\s*सुरक्षा|अफारा|मूंगफली\s*खली/i.test(
      lower
    )
  ) {
    let fodderType: GreenGuardFodderType = 'young_jowar';
    if (/\b(lucerne|berseem|legume|bloat|dew)\b|ಇಬ್ಬನಿ|ಹೊಟ್ಟೆ\s*ಉಬ್ಬರ|మంచు|లూసర్న్|பனி|உப்புசம்|മഞ്ഞ്|വയറുപെരുക്കം|ओस|बरसीम|अफारा/i.test(lower)) {
      fodderType = 'dawn_legumes';
    } else if (/\b(cake|groundnut|aflatoxin|mold|damp|pellet|concentrate)\b|ಹಿಂಡಿ|ಬೂಷ್ಟು|చెక్క|బూజు|புண்ணாக்கு|பூஞ்சை|പിണ്ണാക്ക്|പൂപ്പൽ|खली|फफूंद/i.test(lower)) {
      fodderType = 'damp_cake';
    } else if (/\b(safe\s*fodder|mature|balanced)\b|ಬಲಿತ|ముదిరిన|முதிர்ந்த|മൂത്ത|पका\s*चारा/i.test(lower)) {
      fodderType = 'safe_balanced';
    }
    return { kind: 'green_guard', fodderType };
  }

  // 1d. Zero-Scale Body Weight (Schaeffer's Formula): "Cow weight girth 68 length 56"
  if (
    /\b(girth|schaeffer|cow\s*weight|buffalo\s*weight|heifer\s*weight|body\s*weight)\b|ಎದೆ\s*ಸುತ್ತಳತೆ|ಹಸುವಿನ\s*ತೂಕ|ఛాతీ\s*చుట్టుకొలత|ఆవు\s*బరువు|மார்பு\s*சுற்றளவு|மாட்டு\s*எடை|നെഞ്ചളവ്|പശു\s*തൂക്കം|सीने\s*की\s*गोलाई|गाय\s*का\s*वजन|गाय\s*वज़न/i.test(
      lower
    )
  ) {
    const girthValue = extractNumericAfter(
      lower,
      /(?:girth|chest|ಸುತ್ತಳತೆ|చుట్టుకొలత|சுற்றளவு|നെഞ്ചളവ്|गोलाई)\s*(?:is|:|=)?\s*(\d+(?:\.\d+)?)/i
    );
    const lengthValue = extractNumericAfter(
      lower,
      /(?:length|long|ಉದ್ದ|పొడవు|நீளம்|നീളം|लंबाई)\s*(?:is|:|=)?\s*(\d+(?:\.\d+)?)/i
    );
    const isCm = /\b(cm|centimet(?:er|re)s?)\b|ಸೆಂ\.?ಮೀ|సెం\.?మీ|செ\.?மீ|സെ\.?മീ|सेमी/i.test(lower);
    const unit: 'in' | 'cm' = isCm || girthValue > 110 || lengthValue > 100 ? 'cm' : 'in';
    if (girthValue > 0 && lengthValue > 0) {
      const cowName = extractCowName(
        normalizedDigits.replace(/\b(weight|girth|length|inches?|inch|cm|schaeffer|body|calculate|estimate|check)\b/gi, ' ')
      );
      return {
        kind: 'cow_weight',
        cowName,
        animalType: species,
        girthValue,
        lengthValue,
        unit,
      };
    }
    return { kind: 'open_modal', tab: 'forecast' };
  }

  // 1e. Lactation-Stagger 12-Month Milk Cashflow & Dry-Shed Trap
  if (
    /\b(12\s*month|twelve\s*month|milk\s*cashflow|cashflow|dry[- ]?shed|lactation\s*stagger|stagger|year\s*milk\s*forecast)\b|12\s*ತಿಂಗಳ|ಒಣ\s*ಕೊಟ್ಟಿಗೆ|12\s*నెలల|ఎండు\s*షెడ్|12\s*மாத|வறண்ட\s*கொட்டகை|12\s*മാസ|വറ്റൽ\s*കാല|12\s*माह|सूखा\s*शेड/i.test(
      lower
    )
  ) {
    return { kind: 'lactation_stagger' };
  }

  // 2. Cow antibiotic withdrawal lock (e.g. "Gauri mastitis injection 4 days withdrawal")
  if (/\b(withdrawal|mastitis|antibiotic|injection)\b|ಆಂಟಿಬಯಾಟಿಕ್|ಕೆಚ್ಚಲು|ఇంజెక్షన్|ஆன்டிபயாடிக்|ആന്റിബയോട്ടിക്|एंटीबायोटिक|इंजेक्शन|थनैला/i.test(lower)) {
    const daysMatch = /(\d+)\s*(?:days?|d\b|ದಿನ|రోజులు|நாட்கள்|ദിവസം|दिन)/i.exec(lower);
    const withdrawalDays = daysMatch ? Math.max(1, Math.min(30, Number(daysMatch[1]) || 4)) : 4;
    const cowName = extractCowName(normalizedDigits);
    const medicineName = /\bmastitis\b|ಕೆಚ್ಚಲು|పొదుగు|மடி|അകിടു|थनैला/i.test(lower)
      ? 'Mastitis antibiotic injection'
      : 'Antibiotic injection';
    return {
      kind: 'cow_withdrawal',
      cowName,
      species,
      withdrawalDays,
      medicineName,
    };
  }

  // 3. Cow AI / Heat logged (e.g. "Gauri AI done today") vs check cow heat dates
  if (/\b(check|show|list|when|upcoming)\b.*\b(heat|ai|calving|cow|breeding|withdrawal)\b|ಹಸು.*ದಿನಾಂಕ|ఆవు.*తేదీ|மாடு.*தேதி|പശു.*തീയതി|गाय.*तारीख/i.test(lower)) {
    return { kind: 'check_cow_heat' };
  }
  if (/\b(ai\s+done|inseminat|bred|heat\s+today|heat\s+logged|crossed)\b|ಕೃತಕ\s*ಗರ್ಭ|ಎದೆಗೆ\s*ಬಂದ|ఎదకు|சினை\s*ஊசி|ബീജദാനം|कृत्रिम\s*गर्भाधान/i.test(lower)) {
    return {
      kind: 'cow_ai_heat',
      cowName: extractCowName(normalizedDigits),
      species,
      eventDate: todayDateString(),
    };
  }

  // 4. AMCS pending / dispute check
  if (/\b(amcs|dcs)\b.*\b(pending|sync|missing|dispute|check|proof)\b|\b(unsynced|pending\s+pours?)\b|AMCS\s*ಬಾಕಿ|AMCS\s*పెండింగ్|AMCS\s*பாக்கி|AMCS\s*ബാക്കി|AMCS\s*बाकी/i.test(lower)) {
    return { kind: 'amcs_pending' };
  }

  // 5. Monthly milk bill / profit / Ksheera Dhare subsidy
  if (/\b(monthly|month|bill|profit|subsidy|incentive|ksheera\s*dhare|payout|income|total\s+milk)\b|ತಿಂಗಳ\s*ಹಾಲು|ಕ್ಷೀರಧಾರೆ|ಲಾಭ|నెలవారీ\s*పాలు|மாதாந்திர\s*பால்|മാസ\s*പാൽ|मासिक\s*दूध|सब्सिडी/i.test(lower)) {
    // Only treat as monthly summary if it does NOT look like logging a single pour with litres
    if (!/(\d+(?:\.\d+)?)\s*(?:litres?|liters?|ltrs?|l\b|ಲೀಟರ್|ಲೀ|లీటర్|லிட்டர்|ലിറ്റർ|लीटर)/i.test(lower)) {
      return { kind: 'monthly_profit' };
    }
  }

  // 6. Milk quality / Low FAT / Slip-Doctor audit
  if (
    /\b(why\s+is\s+my\s+milk\s+fat|fat\s+low|low\s+fat|snf\s+low|low\s+snf|milk\s+quality|slip\s*doctor|fat\s+doctor|heat\s*stress|thi\b)\b|ಫ್ಯಾಟ್\s*ಕಡಿಮೆ|ಹಾಲಿನ\s*ಗುಣಮಟ್ಟ|ఫ్యాట్\s*తక్కువ|கொழுப்பு\s*குறைவு|ഫാറ്റ്\s*കുറവ്|फैट\s*कम/i.test(
      lower
    ) &&
    !/(\d+(?:\.\d+)?)\s*(?:litres?|liters?|ltrs?|l\b|ಲೀಟರ್|ಲೀ|లీటర్|லிட்டர்|ലിറ്റർ|लीटर)/i.test(lower)
  ) {
    return { kind: 'audit_quality' };
  }

  // 7. Log milk pour: extract litres + optional fat, snf, clr, rate, shift
  const litres = extractNumericAfter(
    lower,
    /(\d+(?:\.\d+)?)\s*(?:litres?|liters?|ltrs?|lts?|l\b|ಲೀಟರ್|ಲೀ|లీటర్లు|లీటర్|லிட்டர்|ലിറ്റർ|लीटर)/i
  );

  if (litres > 0) {
    const isEvening =
      /\b(evening|eve|pm|night|sanje|shaam|sham|sayankalam|maalai|vaikittu)\b|ಸಂಜೆ|సాయంత్రం|மாலை|വൈകിട്ട്|शाम/i.test(
        lower
      );
    const isMorning =
      /\b(morning|morn|am|beligge|subah|udayam|kaalai|raavile)\b|ಬೆಳಿಗ್ಗೆ|ఉదయం|காலை|രാവിലെ|सुबह/i.test(
        lower
      );
    const shift: MilkShift = isEvening
      ? 'evening'
      : isMorning
        ? 'morning'
        : new Date().getHours() >= 14
          ? 'evening'
          : 'morning';

    const fat = extractNumericAfter(
      lower,
      /(?:fat|ಫ್ಯಾಟ್|ఫ్యాట్|பேட்|கொழுப்பு|ഫാറ്റ്|फैट)\s*(?:is|:|=)?\s*(\d+(?:\.\d+)?)/i
    );
    const snf = extractNumericAfter(
      lower,
      /(?:snf|ಎಸ್‌ಎನ್‌ಎಫ್|ಎಸ್ಎನ್ಎಫ್|ఎస్‌ఎన్‌ఎఫ్|எஸ்என்எப்|എസ്എൻഎഫ്|एसएनएफ)\s*(?:is|:|=)?\s*(\d+(?:\.\d+)?)/i
    );
    const clr = extractNumericAfter(
      lower,
      /(?:clr|ಸಿಎಲ್‌ಆರ್|ಸಿಎಲ್ಆರ್|సిఎల్‌ఆర్|சிஎல்ஆர்|സിഎൽആർ|सीएलआर)\s*(?:is|:|=)?\s*(\d+(?:\.\d+)?)/i
    );
    const ratePerLitre = extractNumericAfter(
      lower,
      /(?:rate|price|rs\.?|₹|ದರ|ధర|రేటు|விலை|വില|दर|रेट)\s*(?:is|:|=|@)?\s*(\d+(?:\.\d+)?)/i
    );

    const effectiveSnf = snf > 0 ? snf : (computeRichmondSnf(clr, fat) ?? 0);
    const effectiveRate = ratePerLitre > 0 ? ratePerLitre : species === 'buffalo' ? 48 : 34;
    const totalAmount = round2(litres * effectiveRate);

    return {
      kind: 'log_pour',
      shift,
      animalType: species,
      litres,
      fat,
      snf: effectiveSnf,
      clr,
      ratePerLitre: effectiveRate,
      totalAmount,
    };
  }

  // Fallback for general dairy / milk / cow heat queries
  if (/\b(heat|calving|cow|buffalo|breeding)\b|ಹಸು|ఆవు|பசு|പശു|गाय/i.test(lower)) {
    return { kind: 'check_cow_heat' };
  }
  return { kind: 'audit_quality' };
}

// --- 6. Confirmation Persist Helpers (Confirm-First Only) ---

export async function saveConfirmedMilkPour(
  db: SQLite.SQLiteDatabase,
  draft: SuggestedMilkPour,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<MilkPourRecord> {
  return addMilkPour(
    db,
    {
      pourDate: draft.pourDate,
      shift: draft.shift,
      animalType: draft.animalType,
      litres: draft.litres,
      fat: draft.fat,
      snf: draft.snf,
      clr: draft.clr,
      ratePerLitre: draft.ratePerLitre,
      totalAmount: draft.totalAmount,
      amcsSynced: false,
      notes: draft.notes,
    },
    ownerId,
    workspaceId
  );
}

export async function saveConfirmedCowAlert(
  db: SQLite.SQLiteDatabase,
  alert: SuggestedCowAlert,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<DairyCowRecord> {
  if (alert.action === 'withdrawal') {
    return upsertDairyCow(
      db,
      {
        name: alert.cowName,
        species: alert.species,
        withdrawalUntilDate: alert.withdrawalUntilDate || addDaysToYmd(todayDateString(), alert.withdrawalDays ?? 4),
        withdrawalMedicine: alert.medicineName || 'Antibiotic injection',
      },
      ownerId,
      workspaceId
    );
  }
  return upsertDairyCow(
    db,
    {
      name: alert.cowName,
      species: alert.species,
      lastAiDate: alert.eventDate,
      lastHeatDate: alert.eventDate,
    },
    ownerId,
    workspaceId
  );
}

export async function saveConfirmedCowWeight(
  db: SQLite.SQLiteDatabase,
  weight: SuggestedCowWeight,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<DairyWeightLogRecord> {
  return addDairyWeightLog(
    db,
    {
      cowName: weight.cowName,
      animalType: weight.animalType,
      girthIn: weight.girthIn,
      lengthIn: weight.lengthIn,
      estimatedKg: weight.estimatedKg,
      dailyDmKg: weight.dailyDmKg,
      heiferAiReady: weight.heiferAiReady,
      measuredDate: weight.measuredDate,
    },
    ownerId,
    workspaceId
  );
}

// --- 7. Full BS Vaani Dairy Shield Query Handler ---

export async function handleDairyShieldQuery(
  rawQuery: string,
  _normalized: string,
  lang: VaaniLang,
  ledgerContext?: VaaniLedgerContext,
  userLocation?: VaaniLocation | null
): Promise<VaaniReply> {
  const ui = getDairyUiStrings(lang);
  const cmd = parseDairyVoiceCommand(rawQuery, lang) ?? { kind: 'audit_quality' as const };
  const today = todayDateString();
  const db = ledgerContext?.db ?? null;
  const ownerId = ledgerContext?.ownerId ?? null;
  const workspaceId = ledgerContext?.workspaceId ?? 'default';

  const [pours, cows, financeEntries, prefs, weather] = await Promise.all([
    db ? listMilkPours(db, ownerId, workspaceId, 180).catch(() => []) : Promise.resolve([]),
    db ? listDairyCows(db, ownerId, workspaceId).catch(() => []) : Promise.resolve([]),
    db ? listFinanceEntries(db, ownerId, workspaceId).catch(() => []) : Promise.resolve([]),
    loadDairyPrefs(),
    fetchLiveWeather({ userLocation }).catch(() => null),
  ]);

  const activeLocks = getActiveWithdrawalCows(cows, today);
  const withdrawalWarning = buildWithdrawalWarningText(activeLocks, lang);

  // A. Open Dairy Shield modal directly
  if (cmd.kind === 'open_modal') {
    const text = withdrawalWarning
      ? `${ui.vaaniOpenShieldBtn}. ${withdrawalWarning}`
      : `${ui.modalTitle} — ${ui.modalSubtitle}.`;
    return {
      intent: 'dairy_shield',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'local_ledger',
      openDairyShield: true,
      openDairyShieldTab: cmd.tab,
    };
  }

  // A2. Open Cow Care & Dung Score tab
  if (cmd.kind === 'dung_check') {
    const cs = getDairyCareStrings(lang);
    const text = `${cs.gobarTitle}: ${cs.vaaniCareOpenHint}`;
    return {
      intent: 'dairy_shield',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'local_ledger',
      openDairyShield: true,
      openDairyShieldTab: 'care',
    };
  }

  // A3. Start Chill-Clock ("Milking finished" / "Start milk chill clock")
  if (cmd.kind === 'start_chill_clock') {
    const cs = getDairyCareStrings(lang);
    const tempC = weather?.tempC ?? 30;
    const humidityPct = weather?.humidity ?? 65;
    const safeMinutes = computeSafeChillMinutes({ tempC, humidityPct, waterBathApplied: false });
    const shift: MilkShift = new Date().getHours() >= 14 ? 'evening' : 'morning';
    let sessionRecord: DairyChillSessionRecord = {
      id: `chill-${Date.now()}`,
      ownerId,
      workspaceId,
      shift,
      milkingDoneAt: new Date().toISOString(),
      ambientTempC: tempC,
      humidityPct,
      safeMinutes,
      waterBathApplied: false,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    if (db) {
      sessionRecord = await startDairyChillSession(
        db,
        {
          shift,
          ambientTempC: tempC,
          humidityPct,
          safeMinutes,
          waterBathApplied: false,
        },
        ownerId,
        workspaceId
      );
      void scheduleChillClockWarning(sessionRecord, lang).catch(() => {});
    }
    const state = computeChillCountdownState(sessionRecord, lang);
    const text = `${cs.chillTitle} (${tempC}°C, ${humidityPct}%): ${state.remainingMinutes} ${cs.chillMinsLeftLabel}. ${state.tip}`;
    return {
      intent: 'dairy_shield',
      text,
      spokenText: state.spokenSummary,
      sources: [],
      trustBadge: weather ? 'live_api' : 'calculator',
    };
  }

  // A4. Green-Guard Fodder Poisoning & Bloat Radar
  if (cmd.kind === 'green_guard') {
    const rainfall = await fetchRecentRainfallContext(userLocation).catch(() => null);
    const evalResult = evaluateGreenGuardFodder({
      fodderType: cmd.fodderType,
      weather,
      rainfall,
      lang,
    });
    const text = `${evalResult.badgeLabel}: ${evalResult.headline}\n${evalResult.advice}`;
    return {
      intent: 'dairy_shield',
      text,
      spokenText: evalResult.spokenSummary,
      sources: [],
      trustBadge: weather ? 'live_api' : 'calculator',
    };
  }

  // A5. Zero-Scale Body Weight (Schaeffer's Formula) — Confirm-First
  if (cmd.kind === 'cow_weight') {
    const calc = computeSchaefferWeight({
      girthValue: cmd.girthValue,
      lengthValue: cmd.lengthValue,
      unit: cmd.unit,
      animalType: cmd.animalType,
      cowName: cmd.cowName,
      lang,
    });
    if (calc) {
      const draft: SuggestedCowWeight = {
        cowName: cmd.cowName,
        animalType: cmd.animalType,
        girthIn: calc.girthIn,
        lengthIn: calc.lengthIn,
        estimatedKg: calc.estimatedKg,
        dailyDmMinKg: calc.dailyDmMinKg,
        dailyDmMaxKg: calc.dailyDmMaxKg,
        dailyDmKg: calc.dailyDmKg,
        heiferAiReady: calc.heiferAiReady,
        measuredDate: today,
        summaryText: calc.spokenSummary,
      };
      return {
        intent: 'dairy_shield',
        text: calc.spokenSummary,
        spokenText: calc.spokenSummary,
        sources: [],
        trustBadge: 'calculator',
        suggestedCowWeight: draft,
        expectsFollowUp: true,
      };
    }
  }

  // A6. Lactation-Stagger 12-Month Milk Cashflow & Dry-Shed Trap
  if (cmd.kind === 'lactation_stagger') {
    const forecast = computeLactationStaggerForecast({
      cows,
      pours,
      lang,
      todayYmd: today,
    });
    const text = `${forecast.headline}\n${forecast.advice}`;
    return {
      intent: 'dairy_shield',
      text,
      spokenText: forecast.spokenSummary,
      sources: [],
      trustBadge: 'local_ledger',
    };
  }

  // B. Confirm-First Milk Pour Draft
  if (cmd.kind === 'log_pour') {
    const thi = weather ? computeThi(weather.tempC, weather.humidity) : null;
    const diagnosis = diagnoseMilkSlip({
      fat: cmd.fat,
      snf: cmd.snf,
      clr: cmd.clr,
      animalType: cmd.animalType,
      thi,
      lang,
    });
    const shiftLbl = cmd.shift === 'evening' ? ui.shiftEvening : ui.shiftMorning;
    const qaParts = [
      cmd.fat > 0 ? `FAT ${cmd.fat}%` : '',
      cmd.snf > 0 ? `SNF ${cmd.snf}%` : '',
      cmd.clr > 0 ? `CLR ${cmd.clr}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    const draft: SuggestedMilkPour = {
      pourDate: today,
      shift: cmd.shift,
      animalType: cmd.animalType,
      litres: cmd.litres,
      fat: cmd.fat,
      snf: cmd.snf,
      clr: cmd.clr,
      ratePerLitre: cmd.ratePerLitre,
      totalAmount: cmd.totalAmount,
      diagnosisHeadline: diagnosis.headline,
      diagnosisSeverity: diagnosis.severity,
      ...(withdrawalWarning ? { activeWithdrawalWarning: withdrawalWarning } : {}),
      notes: qaParts,
    };

    const confirmLineByLang: Record<VaaniLang, string> = {
      'en-IN': `Milk pour draft ready: ${shiftLbl} ${cmd.litres} L${qaParts ? ` (${qaParts})` : ''} at ₹${cmd.ratePerLitre}/L = ${formatINR(cmd.totalAmount)}. ${diagnosis.headline}. Say "Yes" or tap Confirm to save.`,
      'kn-IN': `ಹಾಲಿನ ಪೌರ್ ಕರಡು ಸಿದ್ಧ: ${shiftLbl} ${cmd.litres} ಲೀಟರ್${qaParts ? ` (${qaParts})` : ''}, ₹${cmd.ratePerLitre}/ಲೀ = ${formatINR(cmd.totalAmount)}. ${diagnosis.headline}. ಉಳಿಸಲು "ಹೌದು" ಹೇಳಿ ಅಥವಾ Confirm ಒತ್ತಿ.`,
      'kn-en': `Milk pour draft ready: ${shiftLbl} ${cmd.litres} L${qaParts ? ` (${qaParts})` : ''}, ₹${cmd.ratePerLitre}/L = ${formatINR(cmd.totalAmount)}. ${diagnosis.headline}. Save maadakke "Yes" heli athava Confirm otti.`,
      'te-IN': `పాల పోత డ్రాఫ్ట్ సిద్ధం: ${shiftLbl} ${cmd.litres} లీటర్లు${qaParts ? ` (${qaParts})` : ''}, ₹${cmd.ratePerLitre}/లీ = ${formatINR(cmd.totalAmount)}. ${diagnosis.headline}. సేవ్ చేయడానికి "అవును" చెప్పండి లేదా Confirm నొక్కండి.`,
      'ta-IN': `பால் பதிவு வரைவு தயார்: ${shiftLbl} ${cmd.litres} லிட்டர்${qaParts ? ` (${qaParts})` : ''}, ₹${cmd.ratePerLitre}/லீ = ${formatINR(cmd.totalAmount)}. ${diagnosis.headline}. சேமிக்க "ஆம்" சொல்லுங்கள் அல்லது Confirm அழுத்தவும்.`,
      'ml-IN': `പാൽ അളവ് ഡ്രാഫ്റ്റ് തയ്യാർ: ${shiftLbl} ${cmd.litres} ലിറ്റർ${qaParts ? ` (${qaParts})` : ''}, ₹${cmd.ratePerLitre}/ലി = ${formatINR(cmd.totalAmount)}. ${diagnosis.headline}. സേവ് ചെയ്യാൻ "അതെ" പറയുക അല്ലെങ്കിൽ Confirm അമർത്തുക.`,
      'hi-IN': `दूध एंट्री ड्राफ्ट तैयार: ${shiftLbl} ${cmd.litres} लीटर${qaParts ? ` (${qaParts})` : ''}, ₹${cmd.ratePerLitre}/ली = ${formatINR(cmd.totalAmount)}। ${diagnosis.headline}। सेव करने के लिए "हाँ" बोलें या Confirm दबाएं।`,
    };

    const fullText = withdrawalWarning
      ? `${withdrawalWarning}\n\n${confirmLineByLang[lang]}`
      : confirmLineByLang[lang];

    return {
      intent: 'dairy_shield',
      text: fullText,
      spokenText: fullText,
      sources: [],
      trustBadge: 'local_ledger',
      suggestedMilkPour: draft,
      expectsFollowUp: true,
    };
  }

  // C. Confirm-First Cow Antibiotic Withdrawal Lock
  if (cmd.kind === 'cow_withdrawal') {
    const untilDate = addDaysToYmd(today, cmd.withdrawalDays);
    const summaryText = `${cmd.cowName}: ${ui.withdrawalLockTitle} — ${ui.withdrawalLockUntil} ${untilDate} (${cmd.withdrawalDays}d, ${cmd.medicineName}).`;
    const alert: SuggestedCowAlert = {
      action: 'withdrawal',
      cowName: cmd.cowName,
      species: cmd.species,
      eventDate: today,
      withdrawalDays: cmd.withdrawalDays,
      withdrawalUntilDate: untilDate,
      medicineName: cmd.medicineName,
      summaryText,
    };

    return {
      intent: 'dairy_shield',
      text: summaryText,
      spokenText: summaryText,
      sources: [],
      trustBadge: 'local_ledger',
      suggestedCowAlert: alert,
      expectsFollowUp: true,
    };
  }

  // D. Confirm-First Cow AI / Heat Date
  if (cmd.kind === 'cow_ai_heat') {
    const radar = computeCowBreedingRadar(
      { lastAiDate: cmd.eventDate, lastHeatDate: cmd.eventDate },
      today
    )!;
    const summaryText =
      `${cmd.cowName} (${cmd.eventDate}): ${ui.repeatHeatLabel} ${radar.repeatHeatStartDate}–${radar.repeatHeatPeakDate}, ` +
      `${ui.pregCheckLabel} ${radar.pregnancyCheckDate}, ${ui.dryOffLabel} ${radar.dryOffDate}, ${ui.calvingPrepLabel} ${radar.calvingPrepDate}.`;

    const alert: SuggestedCowAlert = {
      action: 'ai_heat',
      cowName: cmd.cowName,
      species: cmd.species,
      eventDate: cmd.eventDate,
      repeatHeatDate: radar.repeatHeatPeakDate,
      pregnancyCheckDate: radar.pregnancyCheckDate,
      dryOffDate: radar.dryOffDate,
      calvingDate: radar.calvingPrepDate,
      summaryText,
    };

    return {
      intent: 'dairy_shield',
      text: summaryText,
      spokenText: summaryText,
      sources: [],
      trustBadge: 'local_ledger',
      suggestedCowAlert: alert,
      expectsFollowUp: true,
    };
  }

  // E. Check Cow Heat Dates & Withdrawal Status
  if (cmd.kind === 'check_cow_heat') {
    if (cows.length === 0) {
      return {
        intent: 'dairy_shield',
        text: ui.noCowsYet,
        spokenText: ui.noCowsYet,
        sources: [],
        trustBadge: 'local_ledger',
        openDairyShield: false,
      };
    }
    const cowLines = cows.slice(0, 6).map((c) => {
      const radar = computeCowBreedingRadar(c, today);
      const lock =
        c.withdrawalUntilDate && c.withdrawalUntilDate >= today
          ? ` | ${ui.withdrawalLockTitle}: ${c.withdrawalUntilDate}`
          : '';
      if (!radar) {
        return `• ${c.name}${lock}`;
      }
      return `• ${c.name}: ${ui.repeatHeatLabel} ${radar.repeatHeatPeakDate}, ${ui.calvingPrepLabel} ${radar.calvingPrepDate}${lock}`;
    });
    const text = [
      withdrawalWarning,
      `${ui.cowsHeading}:`,
      ...cowLines,
    ]
      .filter(Boolean)
      .join('\n');

    return {
      intent: 'dairy_shield',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'local_ledger',
      shareText: buildDairyVetBriefSlip({
        pours,
        cows,
        weather,
        lang,
      }),
      shareLabel: ui.shareVetBriefBtn,
    };
  }

  // F. AMCS Pending Check
  if (cmd.kind === 'amcs_pending') {
    const pending = pours.filter((p) => !p.amcsSynced);
    if (pending.length === 0) {
      return {
        intent: 'dairy_shield',
        text: ui.amcsNoPendingToast,
        spokenText: ui.amcsNoPendingToast,
        sources: [],
        trustBadge: 'local_ledger',
      };
    }
    const slip = buildAmcsDisputeSlip({
      societyName: prefs.societyName,
      pendingPours: pending,
      lang,
    });
    const totalPendingL = round2(pending.reduce((s, p) => s + p.litres, 0));
    const totalPendingAmt = round2(pending.reduce((s, p) => s + p.totalAmount, 0));
    const text = `${ui.amcsPendingBadge}: ${pending.length} (${totalPendingL} L, ${formatINR(totalPendingAmt)}).\n${slip}`;
    return {
      intent: 'dairy_shield',
      text,
      spokenText: `${ui.amcsPendingBadge}: ${pending.length}, ${totalPendingL} L, ${formatINR(totalPendingAmt)}.`,
      sources: [],
      trustBadge: 'local_ledger',
      shareText: slip,
      shareLabel: ui.shareAmcsDisputeBtn,
    };
  }

  // G. Monthly Milk Bill & True Net Dairy Profit + Ksheera Dhare Subsidy
  if (cmd.kind === 'monthly_profit') {
    const ym = today.slice(0, 7);
    const summary = computeMonthlyDairyProfit({
      pours,
      financeEntries,
      yearMonth: ym,
      subsidyPerLitre: prefs.subsidyPerLitre,
    });
    const text = [
      `${ui.monthlyHeading} (${ym}):`,
      `• ${ui.totalQtyLabel}: ${summary.totalLitres} L (${summary.poursCount})`,
      `• ${ui.avgFatLabel}: ${summary.avgFat}% | ${ui.avgSnfLabel}: ${summary.avgSnf}%${summary.avgClr > 0 ? ` | ${ui.avgClrLabel}: ${summary.avgClr}` : ''}`,
      `• ${ui.milkPayoutLabel}: ${formatINR(summary.totalMilkPayout)}`,
      `• ${ui.govtIncentiveLabel} (₹${summary.subsidyPerLitre}/L): ${formatINR(summary.expectedGovtIncentive)}`,
      `• ${ui.feedVetExpensesLabel}: -${formatINR(summary.dairyExpenses)}`,
      `• ${ui.trueNetProfitLabel}: ${formatINR(summary.takeHomeDairyProfit)}`,
    ].join('\n');

    return {
      intent: 'dairy_shield',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'calculator',
    };
  }

  // H. Milk Quality / Slip-Doctor + Live THI Heat-Stress Audit
  const latest = pours[0] ?? null;
  const heatResult = weather
    ? evaluateDairyHeatStress(weather.tempC, weather.humidity, lang)
    : null;
  const diagnosis = diagnoseMilkSlip({
    fat: latest?.fat ?? 3.3,
    snf: latest?.snf ?? 8.4,
    clr: latest?.clr ?? 0,
    animalType: latest?.animalType ?? 'cow',
    thi: heatResult?.thi ?? null,
    lang,
  });

  const lines: string[] = [];
  if (withdrawalWarning) lines.push(withdrawalWarning);
  if (heatResult) {
    lines.push(`${ui.thiMeterTitle}: THI ${heatResult.thi} (${heatResult.tempC}°C, ${heatResult.humidityPct}%) — ${heatResult.badgeLabel}.`);
  }
  lines.push(diagnosis.headline);
  diagnosis.tips.forEach((tip) => lines.push(`• ${tip}`));

  const text = lines.join('\n');
  return {
    intent: 'dairy_shield',
    text,
    spokenText: text,
    sources: [],
    trustBadge: heatResult ? 'live_api' : 'calculator',
    shareText: buildDairyVetBriefSlip({ pours, cows, weather, lang }),
    shareLabel: ui.shareVetBriefBtn,
  };
}
