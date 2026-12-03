import { formatINR } from '../utils/format';
import { VaaniLang } from './types';

export interface PattiCalcInput {
  quantity: number;
  unit: string;
  unitRate: number;
  commissionPct: number;
  chargesAmount: number;
}

export interface PattiCalcResult extends PattiCalcInput {
  grossTotal: number;
  commissionAmount: number;
  netPayable: number;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

const UNIT_PATTERN =
  '(kg|kgs|kilo|kilos|quintal|quintals|qtl|crate|crates|box|boxes|bag|bags|ಕ್ರೇಟ್|ಕ್ವಿಂಟಾಲ್|ಕೆಜಿ|ಚೀಲ|ಕಿಲೋ|क्रेट|क्विंटल|किलो|बोरी|கிரேட்|குவிண்டால்|கிலோ|மூட்டை)';

function normalizeUnitLabel(rawUnit: string, lang: VaaniLang): string {
  const u = rawUnit.toLowerCase();
  if (/quintal|qtl|ಕ್ವಿಂಟಾಲ್|क्विंटल|குவிண்டால்/.test(u)) {
    if (lang === 'kn-IN') return 'ಕ್ವಿಂಟಾಲ್';
    if (lang === 'hi-IN') return 'क्विंटल';
    if (lang === 'ta-IN') return 'குவிண்டால்';
    return 'quintal';
  }
  if (/crate|box|ಕ್ರೇಟ್|क्रेट|கிரேட்/.test(u)) {
    if (lang === 'kn-IN') return 'ಕ್ರೇಟ್';
    if (lang === 'hi-IN') return 'क्रेट';
    if (lang === 'ta-IN') return 'கிரேட்';
    return 'crate';
  }
  if (/bag|ಚೀಲ|बोरी|மூட்டை/.test(u)) {
    if (lang === 'kn-IN') return 'ಚೀಲ';
    if (lang === 'hi-IN') return 'बोरी';
    if (lang === 'ta-IN') return 'மூட்டை';
    return 'bag';
  }
  if (lang === 'kn-IN') return 'ಕೆ.ಜಿ';
  if (lang === 'hi-IN') return 'किग्रा';
  if (lang === 'ta-IN') return 'கிலோ';
  return 'kg';
}

export function hasPattiIntentSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  if (/\bpatti\b|ಪಟ್ಟಿ|पट्टी|பட்டி/.test(combined)) {
    return true;
  }
  const hasQtyUnit = new RegExp(`\\d+(?:\\.\\d+)?\\s*${UNIT_PATTERN}`, 'i').test(combined);
  const hasRateOrCalc =
    /@|\bat\b|\brate\b|\bcommission\b|\bhamali\b|\btransport\b|[×*]|\bx\s*\d|%/.test(combined);
  return hasQtyUnit && hasRateOrCalc;
}

export function parsePattiExpression(
  normalized: string,
  raw: string
): PattiCalcInput | null {
  const text = `${normalized}`.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  const rawClean = raw.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  const source = new RegExp(`\\d+(?:\\.\\d+)?\\s*${UNIT_PATTERN}`, 'i').test(text)
    ? text
    : rawClean;

  const qtyMatch = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${UNIT_PATTERN}`, 'i').exec(source);
  if (!qtyMatch) return null;

  const quantity = Number(qtyMatch[1]);
  const unit = qtyMatch[2];
  if (!Number.isFinite(quantity) || quantity <= 0) return null;

  // Extract optional commission %
  let commissionPct = 0;
  const commMatchBefore =
    /(\d+(?:\.\d+)?)\s*%\s*(?:commission|comm|dalali|arhat|ಕಮಿಷನ್|कमीशन|கமிஷன்)?/i.exec(source);
  const commMatchAfter =
    /(?:commission|comm|dalali|arhat|ಕಮಿಷನ್|कमीशन|கமிஷன்)\s*(\d+(?:\.\d+)?)\s*%?/i.exec(source);
  if (commMatchBefore) {
    commissionPct = Number(commMatchBefore[1]);
  } else if (commMatchAfter) {
    commissionPct = Number(commMatchAfter[1]);
  }
  if (!Number.isFinite(commissionPct) || commissionPct < 0 || commissionPct > 50) {
    commissionPct = 0;
  }

  // Extract optional transport / hamali charges (₹)
  let chargesAmount = 0;
  const chargeAfterRe =
    /(?:transport|hamali|loading|unloading|freight|ಸಾಗಣೆ|ಹಮಾಲಿ|भाड़ा|हमाली|போக்குவரத்து)\s*(?:₹|rs\.?|rupees?)?\s*(\d+(?:\.\d+)?)/gi;
  const chargeBeforeRe =
    /(?:₹|rs\.?)?\s*(\d+(?:\.\d+)?)\s*(?:₹|rs\.?|rupees?)?\s*(?:transport|hamali|loading|unloading|freight|ಸಾಗಣೆ|ಹಮಾಲಿ|भाड़ा|हमाली|போக்குவரத்து)/gi;

  const matchedChargeSpans: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = chargeAfterRe.exec(source)) !== null) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      chargesAmount += val;
      matchedChargeSpans.push(m[0]);
    }
  }
  while ((m = chargeBeforeRe.exec(source)) !== null) {
    if (matchedChargeSpans.some((s) => s.includes(m![0]) || m![0].includes(s))) continue;
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      chargesAmount += val;
      matchedChargeSpans.push(m[0]);
    }
  }

  // Extract unit rate (explicit @ / at / rate / x / ₹ OR standalone number right after qty+unit)
  let unitRate = 0;
  const explicitRate =
    /(?:@|\bat\b|\brate\b|\bprice\b|[×*]|\bx\b|₹|rs\.?)\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)(?!\s*%)/i.exec(
      source.slice(qtyMatch.index + qtyMatch[0].length)
    );
  if (explicitRate) {
    unitRate = Number(explicitRate[1]);
  } else {
    // Strip commission & charge spans and pick the next standalone number after qty+unit
    let remainder = source.slice(qtyMatch.index + qtyMatch[0].length);
    if (commMatchBefore) remainder = remainder.replace(commMatchBefore[0], ' ');
    if (commMatchAfter) remainder = remainder.replace(commMatchAfter[0], ' ');
    for (const span of matchedChargeSpans) {
      remainder = remainder.replace(span, ' ');
    }
    const nextNum = /(\d+(?:\.\d+)?)/.exec(remainder);
    if (nextNum) {
      unitRate = Number(nextNum[1]);
    }
  }

  if (!Number.isFinite(unitRate) || unitRate <= 0) return null;

  return {
    quantity,
    unit,
    unitRate,
    commissionPct: round2(commissionPct),
    chargesAmount: round2(chargesAmount),
  };
}

export function calculateMandiPatti(input: PattiCalcInput): PattiCalcResult {
  const grossTotal = round2(input.quantity * input.unitRate);
  const commissionAmount = round2((grossTotal * input.commissionPct) / 100);
  const netPayable = round2(Math.max(0, grossTotal - commissionAmount - input.chargesAmount));

  return {
    ...input,
    grossTotal,
    commissionAmount,
    netPayable,
  };
}

export function formatPattiReply(res: PattiCalcResult, lang: VaaniLang): string {
  const unitLabel = normalizeUnitLabel(res.unit, lang);
  const gross = formatINR(res.grossTotal);
  const comm = formatINR(res.commissionAmount);
  const charges = formatINR(res.chargesAmount);
  const net = formatINR(res.netPayable);
  const rate = formatINR(res.unitRate);

  if (lang === 'kn-IN') {
    return (
      `ಮಂಡಿ ಪಟ್ಟಿ ಲೆಕ್ಕ (${res.quantity} ${unitLabel} × ${rate}):\n` +
      `• ಒಟ್ಟು ಮೊತ್ತ (Gross): ${gross}\n` +
      `• ಕಮಿಷನ್ (${res.commissionPct}%): -${comm}\n` +
      `• ಸಾಗಣೆ / ಹಮಾಲಿ: -${charges}\n` +
      `• ನಿವ್ವಳ ಪಾವತಿ (Net Payable): ${net}`
    );
  }
  if (lang === 'hi-IN') {
    return (
      `मंडी पट्टी हिसाब (${res.quantity} ${unitLabel} × ${rate}):\n` +
      `• कुल बिक्री (Gross): ${gross}\n` +
      `• कमीशन (${res.commissionPct}%): -${comm}\n` +
      `• भाड़ा / हमाली: -${charges}\n` +
      `• शुद्ध देय राशि (Net Payable): ${net}`
    );
  }
  if (lang === 'ta-IN') {
    return (
      `மண்டி பட்டி கணக்கு (${res.quantity} ${unitLabel} × ${rate}):\n` +
      `• மொத்த தொகை (Gross): ${gross}\n` +
      `• கமிஷன் (${res.commissionPct}%): -${comm}\n` +
      `• போக்குவரத்து / ஹமாலி: -${charges}\n` +
      `• நிகர தொகை (Net Payable): ${net}`
    );
  }
  return (
    `Mandi Patti Calculation (${res.quantity} ${unitLabel} × ${rate}):\n` +
    `• Gross Total: ${gross}\n` +
    `• Commission (${res.commissionPct}%): -${comm}\n` +
    `• Transport / Hamali: -${charges}\n` +
    `• Net Payable: ${net}`
  );
}

export function formatPattiUsageHint(lang: VaaniLang): string {
  if (lang === 'kn-IN') {
    return 'ಮಂಡಿ ಪಟ್ಟಿ ಲೆಕ್ಕಕ್ಕೆ ಪ್ರಮಾಣ, ದರ ಮತ್ತು ಕಮಿಷನ್ ಹೇಳಿ. ಉದಾಹರಣೆ: "20 crates @ 450, 5% comm, 300 transport" ಅಥವಾ "10 quintal @ 2100, 6% comm".';
  }
  if (lang === 'hi-IN') {
    return 'मंडी पट्टी हिसाब के लिए मात्रा, भाव और कमीशन बताएं। उदाहरण: "20 crates @ 450, 5% comm, 300 transport" या "10 quintal @ 2100, 6% comm"।';
  }
  if (lang === 'ta-IN') {
    return 'மண்டி பட்டி கணக்கிற்கு அளவு, விலை மற்றும் கமிஷனைச் சொல்லுங்கள். எடுத்துக்காட்டு: "20 crates @ 450, 5% comm, 300 transport".';
  }
  return 'Tell me quantity, rate, and optional commission/transport for an exact Mandi Patti calculation. Example: "20 crates @ 450, 5% comm, 300 transport".';
}
