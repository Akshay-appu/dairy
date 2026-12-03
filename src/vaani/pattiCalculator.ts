import { formatINR } from '../utils/format';
import { PattiAuditInfo, PattiAuditStatus, VaaniLang } from './types';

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
  totalDeductions: number;
  totalDeductionPct: number;
}

export interface PartialPattiInput {
  quantity: number;
  unit: string;
  commissionPct: number;
  chargesAmount: number;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

const UNIT_PATTERN =
  '(kg|kgs|kilo|kilos|quintal|quintals|qtl|crate|crates|box|boxes|bag|bags|ಕ್ರೇಟ್|ಕ್ವಿಂಟಾಲ್|ಕೆಜಿ|ಚೀಲ|ಕಿಲೋ|क्रेट|क्विंटल|किलो|बोरी|கிரேட்|குவிண்டால்|கிலோ|மூட்டை|క్రేట్|క్వింటాల్|కిలో|బస్తా|ക്രേറ്റ്|ക്വിന്റൽ|കിലോ|ചാക്ക്)';

function normalizeUnitLabel(rawUnit: string, lang: VaaniLang): string {
  const u = rawUnit.toLowerCase();
  if (/quintal|qtl|ಕ್ವಿಂಟಾಲ್|क्विंटल|குவிண்டால்|క్వింటాల్|ക്വിന്റൽ/.test(u)) {
    if (lang === 'kn-IN') return 'ಕ್ವಿಂಟಾಲ್';
    if (lang === 'te-IN') return 'క్వింటాల్';
    if (lang === 'hi-IN') return 'क्विंटल';
    if (lang === 'ta-IN') return 'குவிண்டால்';
    if (lang === 'ml-IN') return 'ക്വിന്റൽ';
    return 'quintal';
  }
  if (/crate|box|ಕ್ರೇಟ್|क्रेट|கிரேட்|క్రేట్|ക്രേറ്റ്/.test(u)) {
    if (lang === 'kn-IN') return 'ಕ್ರೇಟ್';
    if (lang === 'te-IN') return 'క్రేట్';
    if (lang === 'hi-IN') return 'क्रेट';
    if (lang === 'ta-IN') return 'கிரேட்';
    if (lang === 'ml-IN') return 'ക്രേറ്റ്';
    return 'crate';
  }
  if (/bag|ಚೀಲ|बोरी|மூட்டை|బస్తా|ചാക്ക്/.test(u)) {
    if (lang === 'kn-IN') return 'ಚೀಲ';
    if (lang === 'te-IN') return 'బస్తా';
    if (lang === 'hi-IN') return 'बोरी';
    if (lang === 'ta-IN') return 'மூட்டை';
    if (lang === 'ml-IN') return 'ചാക്ക്';
    return 'bag';
  }
  if (lang === 'kn-IN') return 'ಕೆ.ಜಿ';
  if (lang === 'te-IN') return 'కిలో';
  if (lang === 'hi-IN') return 'किग्रा';
  if (lang === 'ta-IN') return 'கிலோ';
  if (lang === 'ml-IN') return 'കിലോ';
  return 'kg';
}

export function hasPattiIntentSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  if (/\bpatti\b|ಪಟ್ಟಿ|पट्टी|பட்டி|పట్టీ|പട്ടി/.test(combined)) {
    return true;
  }
  const hasQtyUnit = new RegExp(`\\d+(?:\\.\\d+)?\\s*${UNIT_PATTERN}`, 'i').test(combined);
  const hasRateOrCalc =
    /@|\bat\b|\brate\b|\bcommission\b|\bhamali\b|\btransport\b|[×*]|\bx\s*\d|%/.test(combined);
  return hasQtyUnit && hasRateOrCalc;
}

function extractCommissionAndCharges(source: string): {
  commissionPct: number;
  chargesAmount: number;
  commMatchBefore: RegExpExecArray | null;
  commMatchAfter: RegExpExecArray | null;
  matchedChargeSpans: string[];
} {
  let commissionPct = 0;
  const commMatchBefore =
    /(\d+(?:\.\d+)?)\s*%\s*(?:commission|comm|dalali|arhat|ಕಮಿಷನ್|कमीशन|கமிஷன்|కమిషన్|കമ്മീഷൻ)?/i.exec(
      source
    );
  const commMatchAfter =
    /(?:commission|comm|dalali|arhat|ಕಮಿಷನ್|कमीशन|கமிஷன்|కమిషన్|കമ്മീഷൻ)\s*(\d+(?:\.\d+)?)\s*%?/i.exec(
      source
    );
  if (commMatchBefore) {
    commissionPct = Number(commMatchBefore[1]);
  } else if (commMatchAfter) {
    commissionPct = Number(commMatchAfter[1]);
  }
  if (!Number.isFinite(commissionPct) || commissionPct < 0 || commissionPct > 50) {
    commissionPct = 0;
  }

  let chargesAmount = 0;
  const chargeAfterRe =
    /(?:transport|hamali|loading|unloading|freight|ಸಾಗಣೆ|ಹಮಾಲಿ|भाड़ा|हमाली|போக்குவரத்து|రవాణా|ഗതാഗതം)\s*(?:₹|rs\.?|rupees?)?\s*(\d+(?:\.\d+)?)/gi;
  const chargeBeforeRe =
    /(?:₹|rs\.?)?\s*(\d+(?:\.\d+)?)\s*(?:₹|rs\.?|rupees?)?\s*(?:transport|hamali|loading|unloading|freight|ಸಾಗಣೆ|ಹಮಾಲಿ|भाड़ा|हमाली|போக்குவரத்து|రవాణా|ഗതാഗതം)/gi;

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

  return {
    commissionPct: round2(commissionPct),
    chargesAmount: round2(chargesAmount),
    commMatchBefore,
    commMatchAfter,
    matchedChargeSpans,
  };
}

/**
 * Extracts partial Patti quantity/unit when user omits the rate
 * (e.g., "mandi patti 20 crates") so the conversation engine can ask for the rate.
 */
export function parsePartialPattiForSlot(
  normalized: string,
  raw: string
): PartialPattiInput | null {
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

  const { commissionPct, chargesAmount } = extractCommissionAndCharges(source);
  return { quantity, unit, commissionPct, chargesAmount };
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

  const { commissionPct, chargesAmount, commMatchBefore, commMatchAfter, matchedChargeSpans } =
    extractCommissionAndCharges(source);

  // Extract unit rate (explicit @ / at / rate / x / ₹ OR standalone number right after qty+unit)
  let unitRate = 0;
  const explicitRate =
    /(?:@|\bat\b|\brate\b|\bprice\b|[×*]|\bx\b|₹|rs\.?)\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)(?!\s*%)/i.exec(
      source.slice(qtyMatch.index + qtyMatch[0].length)
    );
  if (explicitRate) {
    unitRate = Number(explicitRate[1]);
  } else {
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
    commissionPct,
    chargesAmount,
  };
}

export function calculateMandiPatti(input: PattiCalcInput): PattiCalcResult {
  const grossTotal = round2(input.quantity * input.unitRate);
  const commissionAmount = round2((grossTotal * input.commissionPct) / 100);
  const totalDeductions = round2(commissionAmount + input.chargesAmount);
  const totalDeductionPct = grossTotal > 0 ? round2((totalDeductions / grossTotal) * 100) : 0;
  const netPayable = round2(Math.max(0, grossTotal - totalDeductions));

  return {
    ...input,
    grossTotal,
    commissionAmount,
    netPayable,
    totalDeductions,
    totalDeductionPct,
  };
}

/**
 * Audits Mandi Patti deductions against typical South Indian / Karnataka APMC norms
 * (2%–5% fruits/veg commission, ~1% market fee):
 * - fair: commission <= 5% and total deductions <= 12%
 * - caution: commission > 5%..8% or total deductions > 12%..20%
 * - high_alert: commission > 8% or total deductions > 20%
 */
export function auditPattiDeductions(res: PattiCalcResult, lang: VaaniLang): PattiAuditInfo {
  let status: PattiAuditStatus = 'fair';
  if (res.commissionPct > 8 || res.totalDeductionPct > 20) {
    status = 'high_alert';
  } else if (res.commissionPct > 5 || res.totalDeductionPct > 12) {
    status = 'caution';
  }

  const cPct = res.commissionPct;
  const tPct = res.totalDeductionPct;

  switch (lang) {
    case 'kn-IN':
      if (status === 'high_alert') {
        return {
          status,
          title: 'ಹೆಚ್ಚಿನ ಕಡಿತ ಎಚ್ಚರಿಕೆ',
          detail: `ಕಮಿಷನ್ ${cPct}% ಮತ್ತು ಒಟ್ಟು ಕಡಿತ ${tPct}% ಸಾಮಾನ್ಯ ಎಪಿಎಂಸಿ ನಿಯಮಕ್ಕಿಂತ (2%–5%) ತುಂಬಾ ಹೆಚ್ಚಿದೆ. ತೂಕ ಮತ್ತು ಲಾಟ್ ಸ್ಲಿಪ್ ತಕ್ಷಣ ಪರಿಶೀಲಿಸಿ.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      if (status === 'caution') {
        return {
          status,
          title: 'ಕಡಿತ ಪರಿಶೀಲಿಸಿ',
          detail: `ಕಮಿಷನ್ ${cPct}% (ಒಟ್ಟು ಕಡಿತ ${tPct}%) ಸಾಮಾನ್ಯ 2%–5% ಎಪಿಎಂಸಿ ಮಿತಿಗಿಂತ ಸ್ವಲ್ಪ ಹೆಚ್ಚು ಇದೆ. ತೂಕ ಮತ್ತು ರಸೀದಿ ಪರಿಶೀಲಿಸಿ.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      return {
        status,
        title: 'ನ್ಯಾಯಯುತ ಎಪಿಎಂಸಿ ಕಡಿತ',
        detail: `ಕಮಿಷನ್ ${cPct}% ಮತ್ತು ಒಟ್ಟು ಕಡಿತ ${tPct}% ಸಾಮಾನ್ಯ ಕರ್ನಾಟಕ ಎಪಿಎಂಸಿ ನಿಯಮದೊಳಗಿದೆ (2%–5%).`,
        commissionPct: cPct,
        totalDeductionPct: tPct,
      };

    case 'kn-en':
      if (status === 'high_alert') {
        return {
          status,
          title: 'High Deduction Alert',
          detail: `Commission ${cPct}% mattu ottu deduction ${tPct}% normal APMC norm (2%–5%) ginta tumba jaasti ide. Weighment mattu APMC lot slip check maadi.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      if (status === 'caution') {
        return {
          status,
          title: 'Deduction Caution',
          detail: `Commission ${cPct}% (total deduction ${tPct}%) standard 2%–5% APMC range ginta swalpa jaasti ide. Lot slip mattu hamali check maadi.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      return {
        status,
        title: 'Fair APMC Deduction',
        detail: `Commission ${cPct}% mattu total deduction ${tPct}% standard Karnataka / South India APMC norms (2%–5%) olage ide.`,
        commissionPct: cPct,
        totalDeductionPct: tPct,
      };

    case 'te-IN':
      if (status === 'high_alert') {
        return {
          status,
          title: 'అధిక కోత హెచ్చరిక (High Alert)',
          detail: `కమిషన్ ${cPct}% మరియు మొత్తం కోతలు ${tPct}% సాధారణ APMC నిబంధనల (2%–5%) కంటే చాలా ఎక్కువగా ఉన్నాయి. తూకం మరియు APMC లాట్ స్లిప్‌ను తప్పక తనిఖీ చేయండి.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      if (status === 'caution') {
        return {
          status,
          title: 'కోత జాగ్రత్త (Caution)',
          detail: `కమిషన్ ${cPct}% (మొత్తం కోత ${tPct}%) సాధారణ 2%–5% APMC పరిధి కంటే కొంచెం ఎక్కువగా ఉంది. తూకం మరియు రసీదు సరిచూడండి.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      return {
        status,
        title: 'సరైన APMC కోత (Fair)',
        detail: `కమిషన్ ${cPct}% మరియు మొత్తం కోతలు ${tPct}% సాధారణ దక్షిణ భారత APMC నిబంధనలలో (2%–5%) ఉన్నాయి.`,
        commissionPct: cPct,
        totalDeductionPct: tPct,
      };

    case 'ta-IN':
      if (status === 'high_alert') {
        return {
          status,
          title: 'அதிக கழிவு எச்சரிக்கை (High Alert)',
          detail: `கமிஷன் ${cPct}% மற்றும் மொத்த கழிவு ${tPct}% வழக்கமான APMC வரம்பை (2%–5%) விட மிக அதிகம். எடை மற்றும் APMC லாட் சீட்டை உடனே சரிபார்க்கவும்.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      if (status === 'caution') {
        return {
          status,
          title: 'கழிவு எச்சரிக்கை (Caution)',
          detail: `கமிஷன் ${cPct}% (மொத்த கழிவு ${tPct}%) வழக்கமான 2%–5% APMC வரம்பை விட சற்று அதிகம். எடை மற்றும் ரசீதை சரிபார்க்கவும்.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      return {
        status,
        title: 'நியாயமான APMC கழிவு (Fair)',
        detail: `கமிஷன் ${cPct}% மற்றும் மொத்த கழிவு ${tPct}% வழக்கமான தென்னிந்திய APMC விதிகளுக்குள் (2%–5%) உள்ளது.`,
        commissionPct: cPct,
        totalDeductionPct: tPct,
      };

    case 'ml-IN':
      if (status === 'high_alert') {
        return {
          status,
          title: 'ഉയർന്ന കിഴിവ് മുന്നറിയിപ്പ് (High Alert)',
          detail: `കമ്മീഷൻ ${cPct}% ആകെ കിഴിവ് ${tPct}% സാധാരണ APMC പരിധിയേക്കാൾ (2%–5%) വളരെ കൂടുതലാണ്. തൂക്കവും APMC ലോട്ട് സ്ലിപ്പും ഉടൻ പരിശോധിക്കുക.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      if (status === 'caution') {
        return {
          status,
          title: 'കിഴിവ് ശ്രദ്ധിക്കുക (Caution)',
          detail: `കമ്മീഷൻ ${cPct}% (ആകെ കിഴിവ് ${tPct}%) സാധാരണ 2%–5% APMC നിരക്കിനേക്കാൾ അല്പം കൂടുതലാണ്. തൂക്കവും രസീതും പരിശോധിക്കുക.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      return {
        status,
        title: 'ന്യായമായ APMC കിഴിവ് (Fair)',
        detail: `കമ്മീഷൻ ${cPct}% ആകെ കിഴിവ് ${tPct}% സാധാരണ APMC മാനദണ്ഡങ്ങൾക്കുള്ളിലാണ് (2%–5%).`,
        commissionPct: cPct,
        totalDeductionPct: tPct,
      };

    case 'hi-IN':
      if (status === 'high_alert') {
        return {
          status,
          title: 'अधिक कटौती चेतावनी (High Alert)',
          detail: `कमीशन ${cPct}% और कुल कटौती ${tPct}% सामान्य APMC नियम (2%–5%) से बहुत अधिक है। तौल और APMC लॉट पर्ची तुरंत जांचें।`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      if (status === 'caution') {
        return {
          status,
          title: 'कटौती जांचें (Caution)',
          detail: `कमीशन ${cPct}% (कुल कटौती ${tPct}%) सामान्य 2%–5% APMC सीमा से थोड़ा अधिक है। तौल और पर्ची सत्यापित करें।`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      return {
        status,
        title: 'उचित APMC कटौती (Fair)',
        detail: `कमीशन ${cPct}% और कुल कटौती ${tPct}% सामान्य APMC मानक (2%–5%) के भीतर है।`,
        commissionPct: cPct,
        totalDeductionPct: tPct,
      };

    default:
      if (status === 'high_alert') {
        return {
          status,
          title: 'High Deduction Alert',
          detail: `Commission (${cPct}%) and total deductions (${tPct}%) exceed standard South Indian APMC norms (2%–5% + ~1% market fee). Verify the weighment and APMC lot slip before accepting.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      if (status === 'caution') {
        return {
          status,
          title: 'Caution: Above Typical APMC Norm',
          detail: `Commission (${cPct}%, total deductions ${tPct}%) is above the typical 2%–5% APMC range. Double-check the weighment slip and hamali charges.`,
          commissionPct: cPct,
          totalDeductionPct: tPct,
        };
      }
      return {
        status,
        title: 'Fair APMC Deduction',
        detail: `Commission (${cPct}%) and total deductions (${tPct}%) are within standard South Indian / Karnataka APMC norms (2%–5% fruits/veg).`,
        commissionPct: cPct,
        totalDeductionPct: tPct,
      };
  }
}

export function formatPattiReply(
  res: PattiCalcResult,
  lang: VaaniLang,
  audit?: PattiAuditInfo
): string {
  const unitLabel = normalizeUnitLabel(res.unit, lang);
  const gross = formatINR(res.grossTotal);
  const comm = formatINR(res.commissionAmount);
  const charges = formatINR(res.chargesAmount);
  const net = formatINR(res.netPayable);
  const rate = formatINR(res.unitRate);
  const auditInfo = audit ?? auditPattiDeductions(res, lang);

  switch (lang) {
    case 'kn-IN':
      return (
        `ಮಂಡಿ ಪಟ್ಟಿ ಲೆಕ್ಕ (${res.quantity} ${unitLabel} × ${rate}):\n` +
        `• ಒಟ್ಟು ಮೊತ್ತ: ${gross}\n` +
        `• ಕಮಿಷನ್ (${res.commissionPct}%): -${comm}\n` +
        `• ಸಾಗಣೆ / ಹಮಾಲಿ: -${charges}\n` +
        `• ನಿವ್ವಳ ಪಾವತಿ: ${net}\n` +
        `• ಎಪಿಎಂಸಿ ಆಡಿಟ್: ${auditInfo.detail}`
      );
    case 'kn-en':
      return (
        `Mandi Patti Lekka (${res.quantity} ${unitLabel} × ${rate}):\n` +
        `• Ottu Motta (Gross): ${gross}\n` +
        `• Commission (${res.commissionPct}%): -${comm}\n` +
        `• Transport / Hamali: -${charges}\n` +
        `• Net Payable: ${net}\n` +
        `• APMC Audit: ${auditInfo.detail}`
      );
    case 'te-IN':
      return (
        `మండీ పట్టీ లెక్క (${res.quantity} ${unitLabel} × ${rate}):\n` +
        `• మొత్తం విలువ: ${gross}\n` +
        `• కమిషన్ (${res.commissionPct}%): -${comm}\n` +
        `• రవాణా / హమాలీ: -${charges}\n` +
        `• నికర చెల్లింపు: ${net}\n` +
        `• ఏపీఎంసీ ఆడిట్: ${auditInfo.detail}`
      );
    case 'ta-IN':
      return (
        `மண்டி பட்டி கணக்கு (${res.quantity} ${unitLabel} × ${rate}):\n` +
        `• மொத்த தொகை: ${gross}\n` +
        `• கமிஷன் (${res.commissionPct}%): -${comm}\n` +
        `• போக்குவரத்து / ஹமாலி: -${charges}\n` +
        `• நிகர தொகை: ${net}\n` +
        `• சந்தை தணிக்கை: ${auditInfo.detail}`
      );
    case 'ml-IN':
      return (
        `മണ്ടി പട്ടി കണക്ക് (${res.quantity} ${unitLabel} × ${rate}):\n` +
        `• ആകെ തുക: ${gross}\n` +
        `• കമ്മീഷൻ (${res.commissionPct}%): -${comm}\n` +
        `• ഗതാഗതം / ഹമാലി: -${charges}\n` +
        `• അറ്റ തുക: ${net}\n` +
        `• മാർക്കറ്റ് ഓഡിറ്റ്: ${auditInfo.detail}`
      );
    case 'hi-IN':
      return (
        `मंडी पट्टी हिसाब (${res.quantity} ${unitLabel} × ${rate}):\n` +
        `• कुल बिक्री: ${gross}\n` +
        `• कमीशन (${res.commissionPct}%): -${comm}\n` +
        `• भाड़ा / हमाली: -${charges}\n` +
        `• शुद्ध देय राशि: ${net}\n` +
        `• मंडी ऑडिट: ${auditInfo.detail}`
      );
    default:
      return (
        `Talking Patti Audit (${res.quantity} ${unitLabel} × ${rate}):\n` +
        `• Gross Total: ${gross}\n` +
        `• Commission (${res.commissionPct}%): -${comm}\n` +
        `• Transport / Hamali: -${charges}\n` +
        `• Net Payable: ${net}\n` +
        `• APMC Audit: ${auditInfo.detail}`
      );
  }
}

export function formatPattiShareSlip(
  res: PattiCalcResult,
  lang: VaaniLang,
  audit: PattiAuditInfo
): string {
  const body = formatPattiReply(res, lang, audit);
  return `BS Vaani — Talking Patti Slip\n${body}\nStatus: ${audit.title}`;
}

export function formatPattiUsageHint(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN':
      return 'ಮಂಡಿ ಪಟ್ಟಿ ಲೆಕ್ಕಕ್ಕೆ ಪ್ರಮಾಣ, ದರ ಮತ್ತು ಕಮಿಷನ್ ಹೇಳಿ. ಉದಾಹರಣೆ: "20 crates @ 450, 8% comm, 300 transport".';
    case 'kn-en':
      return 'Mandi Patti lekkakke quantity, rate mattu commission heli. Example: "20 crates @ 450, 8% comm, 300 transport".';
    case 'te-IN':
      return 'మండీ పట్టీ లెక్క కోసం పరిమాణం, ధర మరియు కమిషన్ చెప్పండి. ఉదా: "20 crates @ 450, 8% comm, 300 transport".';
    case 'ta-IN':
      return 'மண்டி பட்டி கணக்கிற்கு அளவு, விலை மற்றும் கமிஷனைச் சொல்லுங்கள். எ.கா: "20 crates @ 450, 8% comm, 300 transport".';
    case 'ml-IN':
      return 'മണ്ടി പട്ടി കണക്കിനായി അളവ്, നിരക്ക്, കമ്മീഷൻ പറയുക. ഉദാ: "20 crates @ 450, 8% comm, 300 transport".';
    case 'hi-IN':
      return 'मंडी पट्टी हिसाब के लिए मात्रा, भाव और कमीशन बताएं। उदाहरण: "20 crates @ 450, 8% comm, 300 transport"।';
    default:
      return 'Tell me quantity, rate, and optional commission/transport for an audited Talking Patti. Example: "20 crates @ 450, 8% comm, 300 transport".';
  }
}
