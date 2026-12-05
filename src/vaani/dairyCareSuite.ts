import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  DairyChillSessionRecord,
  DairyCowRecord,
  DairySpecies,
  DungScore,
  MilkPourRecord,
} from '../db/dairyShieldRepo';
import { scheduleDairyCowReminder } from '../services/notifications';
import { formatINR, todayDateString } from '../utils/format';
import { getDairyCareStrings } from './dairyShieldI18n';
import type { CowDungVisionResult } from './geminiBrain';
import type { VaaniLang, VaaniLocation } from './types';
import type { WeatherSummary } from './weatherService';

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseYmd(ymd: string): Date | null {
  const parts = ymd.trim().split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return Number.isFinite(dt.getTime()) ? dt : null;
}

function addDaysYmd(baseYmd: string, days: number): string {
  const dt = parseYmd(baseYmd) ?? new Date();
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const a = parseYmd(fromYmd);
  const b = parseYmd(toYmd);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000));
}

function gestationDaysFor(species: DairySpecies): number {
  return species === 'buffalo' ? 310 : 280;
}

export function resolveExpectedCalvingDate(cow: DairyCowRecord, todayYmd: string): string | null {
  const explicit = cow.calvingDate?.trim() || null;
  const aiBase = cow.lastAiDate?.trim() || cow.lastHeatDate?.trim() || null;
  const fromAi = aiBase ? addDaysYmd(aiBase, gestationDaysFor(cow.species)) : null;

  if (explicit && fromAi) {
    // If explicit calving date is in the future or within last 21 days, prefer it; else if newer AI exists, use AI
    const expDiff = diffDaysYmd(todayYmd, explicit);
    if (expDiff >= -21) return explicit;
    return fromAi;
  }
  return explicit || fromAi;
}

// =============================================================================
// 1. LACTATION-STAGGER — 12-Month Milk Cashflow & Dry-Shed Trap Planner
// =============================================================================

export interface LactationMonthProjection {
  monthIndex: number; // 0..11
  yearMonth: string; // YYYY-MM
  shortLabel: string; // Localized short month name
  projectedLitres: number;
  projectedIncome: number;
  milkingCows: number;
  dryCows: number;
  dryPct: number;
  isDryShedTrap: boolean;
}

export interface LactationStaggerForecast {
  months: LactationMonthProjection[];
  totalCows: number;
  avgRatePerLitre: number;
  baselineMonthlyIncome: number;
  baselineMonthlyLitres: number;
  trapMonths: LactationMonthProjection[];
  hasTrap: boolean;
  recommendedCowToStagger: string | null;
  headline: string;
  advice: string;
  spokenSummary: string;
}

/**
 * Computes standard 305-day lactation factor by days-in-milk (DIM):
 * Month 1 = 0.92x peak, Month 2 = 1.00x peak, Months 3-10 decay ~7.5%/month,
 * >305 DIM tapers to 0.45x until mandatory 60-day dry-off before expected calving.
 */
function lactationFactorForDim(dimDays: number): number {
  if (dimDays < 0) return 0;
  const monthNum = Math.floor(dimDays / 30) + 1; // 1-based lactation month
  if (monthNum <= 1) return 0.92;
  if (monthNum === 2) return 1.0;
  if (dimDays <= 305) {
    return Math.max(0.45, Math.pow(0.925, monthNum - 2));
  }
  return 0.45;
}

export function computeLactationStaggerForecast(params: {
  cows: DairyCowRecord[];
  pours: MilkPourRecord[];
  lang: VaaniLang;
  todayYmd?: string;
}): LactationStaggerForecast {
  const { cows, pours, lang } = params;
  const todayYmd = params.todayYmd || todayDateString();
  const cs = getDairyCareStrings(lang);

  // Recent average ₹/L from milk_pours or default ₹35/L
  const recentPours = pours.slice(0, 60).filter((p) => p.litres > 0);
  const totalLitresRecent = recentPours.reduce((s, p) => s + p.litres, 0);
  const totalAmtRecent = recentPours.reduce((s, p) => s + p.totalAmount, 0);
  const avgRatePerLitre =
    totalLitresRecent > 0 && totalAmtRecent > 0
      ? round2(totalAmtRecent / totalLitresRecent)
      : 35;

  // Estimate shed average daily yield per milking cow from recent pours if cow.avgDailyLitres is unset
  const recentDaysSet = new Set(recentPours.map((p) => p.pourDate));
  const avgShedDailyLitres =
    recentDaysSet.size > 0 ? totalLitresRecent / recentDaysSet.size : 0;
  const fallbackPerCowDaily =
    cows.length > 0 && avgShedDailyLitres > 0
      ? Math.max(5, Math.min(28, round1(avgShedDailyLitres / cows.length)))
      : 11;

  const baseDate = parseYmd(todayYmd) ?? new Date();
  const baseYear = baseDate.getFullYear();
  const baseMonth = baseDate.getMonth();

  const cowBaselines = cows.map((cow) => {
    const peakDaily =
      cow.avgDailyLitres && cow.avgDailyLitres > 0
        ? cow.avgDailyLitres
        : avgShedDailyLitres > 0
          ? fallbackPerCowDaily
          : cow.species === 'buffalo'
            ? 9
            : 12;

    const expectedCalving = resolveExpectedCalvingDate(cow, todayYmd);
    const gestDays = gestationDaysFor(cow.species);
    // Estimate current lactation start (last calving) if cow already calved or is milking mid-lactation
    let lastCalvingYmd: string;
    if (cow.calvingDate?.trim() && diffDaysYmd(cow.calvingDate.trim(), todayYmd) >= 0) {
      lastCalvingYmd = cow.calvingDate.trim();
    } else if (expectedCalving && diffDaysYmd(todayYmd, expectedCalving) > 0) {
      // Pregnant cow: assume previous calving was ~380 days before upcoming calving (approx 100d post-calving AI)
      lastCalvingYmd = addDaysYmd(expectedCalving, -(gestDays + 90));
    } else {
      // Open cow with no calving/AI date: assume steady mid-lactation starting 60 days ago
      lastCalvingYmd = addDaysYmd(todayYmd, -60);
    }

    return {
      cow,
      peakDaily,
      expectedCalving,
      lastCalvingYmd,
    };
  });

  const baselineDailyTotal = cowBaselines.reduce((s, c) => s + c.peakDaily * 0.82, 0);
  const baselineMonthlyLitres = round1(baselineDailyTotal * 30);
  const baselineMonthlyIncome = Math.round(baselineMonthlyLitres * avgRatePerLitre);

  const months: LactationMonthProjection[] = [];

  for (let i = 0; i < 12; i += 1) {
    const dt = new Date(baseYear, baseMonth + i, 15);
    const y = dt.getFullYear();
    const m = dt.getMonth();
    const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
    const midYmd = `${ym}-15`;
    const shortLabel = cs.monthShortNames[m] || ym.slice(5);

    let monthLitres = 0;
    let dryCows = 0;
    let milkingCows = 0;

    for (const entry of cowBaselines) {
      const { peakDaily, expectedCalving, lastCalvingYmd } = entry;

      let isDry = false;
      let dim = diffDaysYmd(lastCalvingYmd, midYmd);

      if (expectedCalving) {
        const daysBeforeCalving = diffDaysYmd(midYmd, expectedCalving);
        if (daysBeforeCalving > 0 && daysBeforeCalving <= 60) {
          // Mandatory 60-day dry-off window before expected calving
          isDry = true;
        } else if (daysBeforeCalving <= 0) {
          // Fresh lactation starts on expectedCalving
          dim = -daysBeforeCalving;
          if (dim > 335) {
            isDry = true;
          }
        }
      } else if (dim > 335) {
        isDry = true;
      }

      if (isDry) {
        dryCows += 1;
      } else {
        milkingCows += 1;
        const factor = lactationFactorForDim(Math.max(0, dim));
        monthLitres += peakDaily * factor * 30;
      }
    }

    const projectedLitres = round1(monthLitres);
    const projectedIncome = Math.round(projectedLitres * avgRatePerLitre);
    const dryPct = cows.length > 0 ? Math.round((dryCows / cows.length) * 100) : 0;
    const isDryShedTrap =
      cows.length > 0 &&
      (dryPct > 60 || (baselineMonthlyIncome > 0 && projectedIncome < baselineMonthlyIncome * 0.35));

    months.push({
      monthIndex: i,
      yearMonth: ym,
      shortLabel,
      projectedLitres,
      projectedIncome,
      milkingCows,
      dryCows,
      dryPct,
      isDryShedTrap,
    });
  }

  const trapMonths = months.filter((m) => m.isDryShedTrap);
  const hasTrap = trapMonths.length > 0;

  // Identify a candidate cow to stagger breeding
  const cowWithAi = cows.find((c) => Boolean(c.lastAiDate || c.lastHeatDate)) ?? cows[0] ?? null;
  const openCow = cows.find((c) => !c.lastAiDate && !c.calvingDate) ?? null;
  const recommendedCowToStagger = openCow?.name || cowWithAi?.name || null;

  let headline = cs.staggerSteadyBadge;
  let advice = cows.length === 0 ? cs.staggerNoCowsHint : cs.staggerSteadyAdvice;

  if (hasTrap) {
    const trapNames = trapMonths.slice(0, 3).map((m) => m.shortLabel).join(', ');
    headline = `${cs.staggerTrapHeadline} (${trapNames})`;
    const staggerAction = recommendedCowToStagger
      ? `${cs.staggerTrapDelayTip} ${recommendedCowToStagger}.`
      : cs.staggerTrapBreedTip;
    advice = `${cs.staggerTrapAdvicePrefix} ${trapNames}. ${staggerAction}`;
  }

  const spokenSummary =
    cows.length === 0
      ? cs.staggerNoCowsHint
      : `${headline}. ${advice} ${cs.staggerBaselineLabel}: ${formatINR(baselineMonthlyIncome)}.`;

  return {
    months,
    totalCows: cows.length,
    avgRatePerLitre,
    baselineMonthlyIncome,
    baselineMonthlyLitres,
    trapMonths,
    hasTrap,
    recommendedCowToStagger,
    headline,
    advice,
    spokenSummary,
  };
}

// =============================================================================
// 2. GREEN-GUARD — Weather-Triggered Fodder Poisoning & Bloat Radar
// =============================================================================

export type GreenGuardFodderType =
  | 'young_jowar'
  | 'dawn_legumes'
  | 'damp_cake'
  | 'safe_balanced';

export interface RecentRainfallContext {
  totalRain14dMm: number;
  recentRain3dMm: number;
  dryDaysBeforeRain: number;
  drySpellThenRain: boolean;
  isOfflineFallback: boolean;
}

export interface GreenGuardEvaluation {
  fodderType: GreenGuardFodderType;
  severity: 'danger' | 'caution' | 'safe';
  badgeLabel: string;
  headline: string;
  advice: string;
  weatherBanner: string;
  tempC: number;
  humidityPct: number;
  drySpellThenRain: boolean;
  spokenSummary: string;
}

const RAINFALL_FETCH_TIMEOUT_MS = 4500;

export async function fetchRecentRainfallContext(
  userLocation?: VaaniLocation | null
): Promise<RecentRainfallContext> {
  if (!userLocation || !Number.isFinite(userLocation.latitude) || !Number.isFinite(userLocation.longitude)) {
    return {
      totalRain14dMm: 0,
      recentRain3dMm: 0,
      dryDaysBeforeRain: 0,
      drySpellThenRain: false,
      isOfflineFallback: true,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RAINFALL_FETCH_TIMEOUT_MS);

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${userLocation.latitude}&longitude=${userLocation.longitude}` +
      `&daily=precipitation_sum&past_days=14&forecast_days=1&timezone=auto`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('Rainfall API unavailable');
    const data = (await res.json()) as { daily?: { precipitation_sum?: number[] } };
    const sums = Array.isArray(data?.daily?.precipitation_sum)
      ? data.daily.precipitation_sum.map((n) => (Number.isFinite(Number(n)) ? Number(n) : 0))
      : [];
    if (sums.length === 0) throw new Error('Empty rainfall data');

    const totalRain14dMm = round1(sums.reduce((a, b) => a + b, 0));
    const last3 = sums.slice(-3);
    const prior = sums.slice(0, Math.max(0, sums.length - 3));
    const recentRain3dMm = round1(last3.reduce((a, b) => a + b, 0));
    const dryDaysBeforeRain = prior.filter((mm) => mm < 1.5).length;
    const drySpellThenRain = recentRain3dMm >= 4 && dryDaysBeforeRain >= 6;

    return {
      totalRain14dMm,
      recentRain3dMm,
      dryDaysBeforeRain,
      drySpellThenRain,
      isOfflineFallback: false,
    };
  } catch {
    return {
      totalRain14dMm: 0,
      recentRain3dMm: 0,
      dryDaysBeforeRain: 0,
      drySpellThenRain: false,
      isOfflineFallback: true,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function evaluateGreenGuardFodder(params: {
  fodderType: GreenGuardFodderType;
  weather?: Pick<WeatherSummary, 'tempC' | 'humidity' | 'rainProbNext6h'> | null;
  rainfall?: RecentRainfallContext | null;
  lang: VaaniLang;
}): GreenGuardEvaluation {
  const { fodderType, weather, rainfall, lang } = params;
  const cs = getDairyCareStrings(lang);

  const tempC = weather?.tempC ?? 30;
  const humidityPct = weather?.humidity ?? 65;
  const drySpellThenRain = Boolean(rainfall?.drySpellThenRain);

  const weatherBanner = drySpellThenRain
    ? cs.greenWeatherDrySpellRain
    : humidityPct >= 80
      ? cs.greenWeatherHighHumidity
      : cs.greenWeatherNormal;

  if (fodderType === 'young_jowar') {
    const headline = cs.jowarDangerHeadline;
    const advice = drySpellThenRain
      ? `${cs.greenWeatherDrySpellRain} ${cs.jowarDangerAdvice}`
      : cs.jowarDangerAdvice;
    return {
      fodderType,
      severity: 'danger',
      badgeLabel: cs.fodderDangerBadge,
      headline,
      advice,
      weatherBanner,
      tempC,
      humidityPct,
      drySpellThenRain,
      spokenSummary: `${headline}. ${advice}`,
    };
  }

  if (fodderType === 'dawn_legumes') {
    const headline = cs.legumeBloatHeadline;
    const advice = cs.legumeBloatAdvice;
    return {
      fodderType,
      severity: humidityPct >= 75 ? 'danger' : 'caution',
      badgeLabel: humidityPct >= 75 ? cs.fodderDangerBadge : cs.fodderCautionBadge,
      headline,
      advice,
      weatherBanner,
      tempC,
      humidityPct,
      drySpellThenRain,
      spokenSummary: `${headline}. ${advice}`,
    };
  }

  if (fodderType === 'damp_cake') {
    const highHumidity = humidityPct >= 80 || (weather?.rainProbNext6h ?? 0) >= 60;
    const headline = highHumidity ? cs.dampCakeAlertHeadline : cs.dampCakeCautionHeadline;
    const advice = highHumidity ? cs.dampCakeAlertAdvice : cs.dampCakeCautionAdvice;
    return {
      fodderType,
      severity: highHumidity ? 'danger' : 'caution',
      badgeLabel: highHumidity ? cs.fodderDangerBadge : cs.fodderCautionBadge,
      headline,
      advice,
      weatherBanner,
      tempC,
      humidityPct,
      drySpellThenRain,
      spokenSummary: `${headline}. ${advice}`,
    };
  }

  return {
    fodderType: 'safe_balanced',
    severity: 'safe',
    badgeLabel: cs.fodderSafeBadge,
    headline: cs.safeFodderHeadline,
    advice: cs.safeFodderAdvice,
    weatherBanner,
    tempC,
    humidityPct,
    drySpellThenRain,
    spokenSummary: `${cs.safeFodderHeadline}. ${cs.safeFodderAdvice}`,
  };
}

// =============================================================================
// 3. GOBAR-SCORE AI — Camera + Offline Visual 1-5 Dung & Feed-Waste Detector
// =============================================================================

export interface DungScoreEvaluation {
  score: DungScore;
  undigestedGrain: boolean;
  severity: 'alert' | 'caution' | 'good';
  scoreLabel: string;
  headline: string;
  advice: string;
  estimatedDailyWasteInrMin: number;
  estimatedDailyWasteInrMax: number;
  spokenSummary: string;
}

export function evaluateDungScore(params: {
  score: DungScore;
  undigestedGrain: boolean;
  lang: VaaniLang;
  visionResult?: CowDungVisionResult | null;
}): DungScoreEvaluation {
  const { score, undigestedGrain, lang, visionResult } = params;
  const cs = getDairyCareStrings(lang);

  const labelMap: Record<DungScore, string> = {
    1: cs.gobarScore1Label,
    2: cs.gobarScore2Label,
    3: cs.gobarScore3Label,
    4: cs.gobarScore4Label,
    5: cs.gobarScore5Label,
  };
  const baseAdviceMap: Record<DungScore, string> = {
    1: cs.gobarScore1Advice,
    2: cs.gobarScore2Advice,
    3: cs.gobarScore3Advice,
    4: cs.gobarScore4Advice,
    5: cs.gobarScore5Advice,
  };

  const severity: 'alert' | 'caution' | 'good' =
    score === 1 || score === 5 || (score === 2 && undigestedGrain)
      ? 'alert'
      : score === 2 || score === 4 || undigestedGrain
        ? 'caution'
        : 'good';

  // Estimate daily wasted pellet cost (₹50–₹110/day) when undigested grain or Score 1/2 detected
  let estimatedDailyWasteInrMin = 0;
  let estimatedDailyWasteInrMax = 0;
  if (score === 1) {
    estimatedDailyWasteInrMin = 80;
    estimatedDailyWasteInrMax = 110;
  } else if (score === 2 && undigestedGrain) {
    estimatedDailyWasteInrMin = 75;
    estimatedDailyWasteInrMax = 110;
  } else if (score === 2 || undigestedGrain) {
    estimatedDailyWasteInrMin = 50;
    estimatedDailyWasteInrMax = 85;
  }

  const scoreLabel = labelMap[score];
  const headline = visionResult?.summary?.trim() || scoreLabel;
  const baseTip = visionResult?.actionTip?.trim() || baseAdviceMap[score];
  const advice =
    undigestedGrain && !visionResult?.actionTip
      ? `${baseTip} ${cs.gobarGrainExtraAdvice}`
      : undigestedGrain && visionResult?.actionTip
        ? `${baseTip} ${cs.gobarGrainExtraAdvice}`
        : baseTip;

  const wasteText =
    estimatedDailyWasteInrMax > 0
      ? ` ${cs.gobarWastedCostLabel}: ₹${estimatedDailyWasteInrMin}–₹${estimatedDailyWasteInrMax}.`
      : '';

  return {
    score,
    undigestedGrain,
    severity,
    scoreLabel,
    headline,
    advice,
    estimatedDailyWasteInrMin,
    estimatedDailyWasteInrMax,
    spokenSummary: `${headline}. ${advice}${wasteText}`,
  };
}

// =============================================================================
// 4. CHILL-CLOCK — Live Milk-Souring Countdown & DCS COB Rejection Shield
// =============================================================================

export interface ChillCountdownState {
  safeMinutes: number;
  elapsedMinutes: number;
  remainingMinutes: number;
  remainingSeconds: number;
  progressPct: number;
  urgency: 'safe' | 'urgent' | 'expired';
  badgeLabel: string;
  tip: string;
  spokenSummary: string;
}

/**
 * Computes safe minutes before lactic acidity risks failing society COB (Clot-on-Boiling):
 * >=35°C: 90m | 31-34°C: 120m | 27-30°C: 165m | 22-26°C: 210m | <22°C: 270m
 * Adjusted -15% if humidity >= 80%, and +35% if cool water bath / wet gunny cloth applied.
 */
export function computeSafeChillMinutes(params: {
  tempC: number;
  humidityPct: number;
  waterBathApplied?: boolean;
}): number {
  const t = Number.isFinite(params.tempC) ? params.tempC : 28;
  const rh = Number.isFinite(params.humidityPct) ? params.humidityPct : 60;

  let baseMins = 270;
  if (t >= 35) baseMins = 90;
  else if (t >= 31) baseMins = 120;
  else if (t >= 27) baseMins = 165;
  else if (t >= 22) baseMins = 210;

  if (rh >= 80) {
    baseMins = baseMins * 0.85;
  }
  if (params.waterBathApplied) {
    baseMins = baseMins * 1.35;
  }

  return Math.max(30, Math.round(baseMins));
}

export function computeChillCountdownState(
  session: DairyChillSessionRecord,
  lang: VaaniLang,
  nowMs: number = Date.now()
): ChillCountdownState {
  const cs = getDairyCareStrings(lang);
  const doneMs = new Date(session.milkingDoneAt).getTime();
  const safeStartMs = Number.isFinite(doneMs) ? doneMs : nowMs;
  const totalMs = session.safeMinutes * 60 * 1000;
  const elapsedMs = Math.max(0, nowMs - safeStartMs);
  const remainingMs = Math.max(0, totalMs - elapsedMs);
  const elapsedMinutes = Math.floor(elapsedMs / 60_000);
  const remainingMinutes = Math.ceil(remainingMs / 60_000);
  const remainingSeconds = Math.floor((remainingMs % 60_000) / 1000);
  const progressPct =
    totalMs > 0 ? Math.max(0, Math.min(100, Math.round((remainingMs / totalMs) * 100))) : 0;

  let urgency: 'safe' | 'urgent' | 'expired' = 'safe';
  let badgeLabel = cs.chillSafeBadge;
  let tip = cs.chillCoolingTip;
  if (remainingMs <= 0) {
    urgency = 'expired';
    badgeLabel = cs.chillExpiredBadge;
    tip = cs.chillExpiredTip;
  } else if (remainingMinutes <= 25) {
    urgency = 'urgent';
    badgeLabel = cs.chillUrgentBadge;
    tip = cs.chillUrgentTip;
  }

  const spokenSummary =
    urgency === 'expired'
      ? `${cs.chillTitle}: ${cs.chillExpiredBadge}. ${tip}`
      : `${cs.chillTitle}: ${remainingMinutes} ${cs.chillMinsLeftLabel}. ${tip}`;

  return {
    safeMinutes: session.safeMinutes,
    elapsedMinutes,
    remainingMinutes,
    remainingSeconds,
    progressPct,
    urgency,
    badgeLabel,
    tip,
    spokenSummary,
  };
}

export async function scheduleChillClockWarning(
  session: DairyChillSessionRecord,
  lang: VaaniLang
): Promise<boolean> {
  const cs = getDairyCareStrings(lang);
  const startMs = new Date(session.milkingDoneAt).getTime();
  const expiryMs = (Number.isFinite(startMs) ? startMs : Date.now()) + session.safeMinutes * 60_000;
  const warnMs = expiryMs - 20 * 60_000;
  if (warnMs <= Date.now() + 15_000) {
    return false;
  }
  const res = await scheduleDairyCowReminder({
    identifier: `dairy-chill-clock-${session.id}`,
    title: cs.chillNotifTitle,
    body: cs.chillNotifBody,
    triggerAtDate: new Date(warnMs),
  });
  return res.scheduled;
}

// =============================================================================
// 5A. TRANSITION-42 CALVING AUTOPILOT & 2-HOUR COLOSTRUM TIMER
// =============================================================================

export type Transition42Phase = 'close_up' | 'calving_day' | 'fresh_cow';

export interface Transition42CowAlert {
  cow: DairyCowRecord;
  targetCalvingDate: string;
  daysRelativeToCalving: number; // -21..0..+21 (negative = before calving, positive = after calving)
  phase: Transition42Phase;
  phaseLabel: string;
  checklist: string;
}

export function evaluateTransition42Cows(
  cows: DairyCowRecord[],
  lang: VaaniLang,
  todayYmd: string = todayDateString()
): Transition42CowAlert[] {
  const cs = getDairyCareStrings(lang);
  const alerts: Transition42CowAlert[] = [];

  for (const cow of cows) {
    const targetCalvingDate = resolveExpectedCalvingDate(cow, todayYmd);
    if (!targetCalvingDate) continue;
    // Negative = days before calving (-21..-1), 0 = calving day, Positive = fresh cow (+1..+21)
    const daysRelativeToCalving = diffDaysYmd(targetCalvingDate, todayYmd);
    if (daysRelativeToCalving < -21 || daysRelativeToCalving > 21) continue;

    let phase: Transition42Phase = 'close_up';
    let phaseLabel = cs.transitionPhaseCloseUp;
    let checklist = cs.transitionCloseUpChecklist;

    if (daysRelativeToCalving === 0) {
      phase = 'calving_day';
      phaseLabel = cs.transitionPhaseCalvingDay;
      checklist = cs.transitionCalvingDayChecklist;
    } else if (daysRelativeToCalving > 0) {
      phase = 'fresh_cow';
      phaseLabel = cs.transitionPhaseFresh;
      checklist = cs.transitionFreshChecklist;
    }

    alerts.push({
      cow,
      targetCalvingDate,
      daysRelativeToCalving,
      phase,
      phaseLabel,
      checklist,
    });
  }

  return alerts.sort(
    (a, b) => Math.abs(a.daysRelativeToCalving) - Math.abs(b.daysRelativeToCalving)
  );
}

export interface ColostrumTimerState {
  cowName: string;
  startedAtIso: string;
  durationMinutes: number; // 120
}

const COLOSTRUM_TIMER_KEY = '@bhoomi_dairy_colostrum_timer_v1';

export async function loadColostrumTimer(): Promise<ColostrumTimerState | null> {
  try {
    const raw = await AsyncStorage.getItem(COLOSTRUM_TIMER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ColostrumTimerState>;
    if (!parsed.startedAtIso) return null;
    return {
      cowName: parsed.cowName?.trim() || '',
      startedAtIso: parsed.startedAtIso,
      durationMinutes: Number(parsed.durationMinutes) > 0 ? Number(parsed.durationMinutes) : 120,
    };
  } catch {
    return null;
  }
}

export async function startColostrumTimer(
  cowName: string,
  lang: VaaniLang
): Promise<ColostrumTimerState> {
  const cs = getDairyCareStrings(lang);
  const state: ColostrumTimerState = {
    cowName: cowName.trim(),
    startedAtIso: new Date().toISOString(),
    durationMinutes: 120,
  };
  try {
    await AsyncStorage.setItem(COLOSTRUM_TIMER_KEY, JSON.stringify(state));
  } catch {
    // Non-fatal
  }
  // Schedule reminder at 90 minutes (30 min before the 2-hour window ends)
  await scheduleDairyCowReminder({
    identifier: 'dairy-colostrum-2h-timer',
    title: cs.colostrumNotifTitle,
    body: state.cowName ? `${state.cowName}: ${cs.colostrumNotifBody}` : cs.colostrumNotifBody,
    triggerAtDate: new Date(Date.now() + 90 * 60_000),
  });
  return state;
}

export async function clearColostrumTimer(): Promise<void> {
  try {
    await AsyncStorage.removeItem(COLOSTRUM_TIMER_KEY);
  } catch {
    // Non-fatal
  }
}

export function computeColostrumRemaining(
  timer: ColostrumTimerState,
  nowMs: number = Date.now()
): { remainingMinutes: number; remainingSeconds: number; isExpired: boolean; progressPct: number } {
  const startMs = new Date(timer.startedAtIso).getTime();
  const totalMs = timer.durationMinutes * 60_000;
  const elapsedMs = Math.max(0, nowMs - (Number.isFinite(startMs) ? startMs : nowMs));
  const remainingMs = Math.max(0, totalMs - elapsedMs);
  return {
    remainingMinutes: Math.floor(remainingMs / 60_000),
    remainingSeconds: Math.floor((remainingMs % 60_000) / 1000),
    isExpired: remainingMs <= 0,
    progressPct: totalMs > 0 ? Math.max(0, Math.min(100, Math.round((remainingMs / totalMs) * 100))) : 0,
  };
}

// =============================================================================
// 5B. ZERO-SCALE BODY WEIGHT (Schaeffer's Formula)
// =============================================================================

export interface SchaefferWeightResult {
  girthIn: number;
  lengthIn: number;
  weightLbs: number;
  estimatedKg: number;
  dailyDmMinKg: number;
  dailyDmMaxKg: number;
  dailyDmKg: number;
  heiferAiReadyCrossbred: boolean; // >= 250 kg
  heiferAiReadyIndigenous: boolean; // >= 230 kg
  heiferAiReady: boolean;
  vetDisclaimer: string;
  spokenSummary: string;
}

export function computeSchaefferWeight(params: {
  girthValue: number;
  lengthValue: number;
  unit: 'in' | 'cm';
  animalType: DairySpecies;
  cowName?: string;
  lang: VaaniLang;
}): SchaefferWeightResult | null {
  const { girthValue, lengthValue, unit, animalType, cowName = '', lang } = params;
  if (!Number.isFinite(girthValue) || girthValue <= 0 || !Number.isFinite(lengthValue) || lengthValue <= 0) {
    return null;
  }

  const girthIn = round2(unit === 'cm' ? girthValue / 2.54 : girthValue);
  const lengthIn = round2(unit === 'cm' ? lengthValue / 2.54 : lengthValue);

  const weightLbs = round1((girthIn * girthIn * lengthIn) / 300);
  const estimatedKg = round1(weightLbs / 2.2046);

  // Daily Dry Matter: 2.5%-3.0% BW for cows, 3.0%-3.2% BW for buffaloes
  const dmMinPct = animalType === 'buffalo' ? 0.03 : 0.025;
  const dmMaxPct = animalType === 'buffalo' ? 0.032 : 0.03;
  const dailyDmMinKg = round1(estimatedKg * dmMinPct);
  const dailyDmMaxKg = round1(estimatedKg * dmMaxPct);
  const dailyDmKg = round1((dailyDmMinKg + dailyDmMaxKg) / 2);

  const heiferAiReadyCrossbred = estimatedKg >= 250;
  const heiferAiReadyIndigenous = estimatedKg >= 230;
  const heiferAiReady = heiferAiReadyIndigenous;

  const cs = getDairyCareStrings(lang);
  const readyLabel = heiferAiReady ? cs.weightHeiferReadyYes : cs.weightHeiferReadyNo;
  const namePrefix = cowName.trim() ? `${cowName.trim()}: ` : '';
  const spokenSummary =
    `${namePrefix}${cs.weightEstKgLabel} ${estimatedKg} kg. ` +
    `${cs.weightDailyDmLabel}: ${dailyDmMinKg}–${dailyDmMaxKg} kg. ` +
    `${cs.weightHeiferReadyLabel}: ${readyLabel}. ${cs.weightVetDisclaimer}`;

  return {
    girthIn,
    lengthIn,
    weightLbs,
    estimatedKg,
    dailyDmMinKg,
    dailyDmMaxKg,
    dailyDmKg,
    heiferAiReadyCrossbred,
    heiferAiReadyIndigenous,
    heiferAiReady,
    vetDisclaimer: cs.weightVetDisclaimer,
    spokenSummary,
  };
}
