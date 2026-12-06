import { normalizeIndicDigits } from '../utils/billing';
import { localizePlaceLabel } from './locationService';
import { VaaniLang, VaaniLocation } from './types';

export type GeminiBrainAction =
  | 'none'
  | 'save_finance'
  | 'save_farm_log'
  | 'save_khata'
  | 'save_crate'
  | 'set_reminder';

export interface GeminiBrainPayload {
  financeType?: 'expense' | 'income';
  amount?: number;
  category?: string;
  note?: string;
  partyName?: string;
  containerType?: 'crate' | 'gunny_bag' | 'tray';
  qtyOut?: number;
  qtyReturned?: number;
  activityText?: string;
  reminderTitle?: string;
  reminderDetail?: string;
}

export interface GeminiBrainResult {
  reply: string;
  spokenReply: string;
  action: GeminiBrainAction;
  payload: GeminiBrainPayload;
}

export interface AskScopedGeminiParams {
  query: string;
  lang: VaaniLang;
  userLocation?: VaaniLocation | null;
  lastCrop?: string | null;
}

const GEMINI_TIMEOUT_MS = 7000;
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

const VALID_ACTIONS: GeminiBrainAction[] = [
  'none',
  'save_finance',
  'save_farm_log',
  'save_khata',
  'save_crate',
  'set_reminder',
];

const LANG_INSTRUCTIONS: Record<VaaniLang, string> = {
  'en-IN': 'Clear, practical Indian English. Concise and farmer-friendly.',
  'kn-IN':
    'STRICTLY pure Kannada script (ಕನ್ನಡ) ONLY. Do not leak English words or units; write every crop, unit, and term naturally in Kannada.',
  'kn-en':
    'Natural Kanglish (conversational Kannada written in English letters mixed with common farm terms).',
  'te-IN':
    'STRICTLY pure Telugu script (తెలుగు) ONLY. Do not leak English words or units; write every crop, unit, and term naturally in Telugu.',
  'ta-IN':
    'STRICTLY pure Tamil script (தமிழ்) ONLY. Do not leak English words or units; write every crop, unit, and term naturally in Tamil.',
  'ml-IN':
    'STRICTLY pure Malayalam script (മലയാളം) ONLY. Do not leak English words or units; write every crop, unit, and term naturally in Malayalam.',
  'hi-IN':
    'STRICTLY pure Hindi Devanagari script (हिन्दी) ONLY. Do not leak English words or units; write every crop, unit, and term naturally in Hindi.',
};

function getGeminiConfig(): { apiKey: string; proxyUrl: string; model: string } {
  const apiKey = (process.env.EXPO_PUBLIC_GEMINI_API_KEY || '').trim();
  const proxyUrl = (process.env.EXPO_PUBLIC_GEMINI_PROXY_URL || '').trim();
  const model = (process.env.EXPO_PUBLIC_GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  return { apiKey, proxyUrl, model };
}

export function isGeminiConfigured(): boolean {
  const { apiKey, proxyUrl } = getGeminiConfig();
  return Boolean(apiKey || proxyUrl);
}

function buildSystemInstruction(
  lang: VaaniLang,
  locationLabel: string,
  lastCrop?: string | null
): string {
  const langRule = LANG_INSTRUCTIONS[lang] || LANG_INSTRUCTIONS['en-IN'];
  const cropHint = lastCrop ? `Recent crop discussed: ${lastCrop}.` : '';
  return [
    'You are BS Vaani, a trusted voice-first AI assistant inside the BhoomiShakti Diary app for Indian farmers, vegetable/fruit retailers, and APMC mandi traders.',
    'STRICT SCOPE: Answer ONLY questions about agriculture, farming, crops, pests, plant diseases, soil health, fertilizers, irrigation, safe pesticide spraying & PHI, farm weather, Indian APMC/mandi trade, produce storage/spoilage, farm finance/khata/crate tracking, and saving farm/shop diary/ledger entries.',
    'OUT-OF-SCOPE GUARDRAIL: If the user asks about unrelated topics (movies, politics, cricket scores, coding, jokes, general trivia, etc.), politely refuse in 1-2 short sentences in the requested language and invite them to ask about farming, mandi prices, or saving records, with action="none".',
    `LANGUAGE RULE: ${langRule}`,
    `USER CONTEXT: Location = ${locationLabel}. ${cropHint}`,
    'VOICE-FRIENDLY STYLE: Keep "reply" concise (2-4 short sentences, practical Indian agri advice) and "spokenReply" smooth to read aloud with no emojis, markdown asterisks, or raw URLs.',
    'ACTION EXTRACTION: If the user wants to save/log an expense, sale/income, farm work/spray/irrigation activity, customer credit (khata/udhaar), empty crate/bardana dispatch or return, or a farm reminder, set "action" to the exact matching type and fill "payload" with clean numbers/strings, and ask the user in "reply" to confirm saving.',
    'RETURN STRICT JSON ONLY matching this exact schema:',
    '{"reply":"...","spokenReply":"...","action":"none"|"save_finance"|"save_farm_log"|"save_khata"|"save_crate"|"set_reminder","payload":{"financeType":"expense"|"income","amount":0,"category":"","note":"","partyName":"","containerType":"crate"|"gunny_bag"|"tray","qtyOut":0,"qtyReturned":0,"activityText":"","reminderTitle":"","reminderDetail":""}}',
  ].join('\n');
}

function extractJsonString(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function sanitizePayload(raw: unknown): GeminiBrainPayload {
  if (!raw || typeof raw !== 'object') return {};
  const p = raw as Record<string, unknown>;
  const out: GeminiBrainPayload = {};

  if (p.financeType === 'expense' || p.financeType === 'income') {
    out.financeType = p.financeType;
  }
  const amount = Number(p.amount);
  if (Number.isFinite(amount) && amount > 0) {
    out.amount = Math.round(amount * 100) / 100;
  }
  if (typeof p.category === 'string' && p.category.trim()) {
    out.category = p.category.trim().slice(0, 60);
  }
  if (typeof p.note === 'string' && p.note.trim()) {
    out.note = p.note.trim().slice(0, 200);
  }
  if (typeof p.partyName === 'string' && p.partyName.trim()) {
    out.partyName = p.partyName.trim().slice(0, 60);
  }
  if (p.containerType === 'crate' || p.containerType === 'gunny_bag' || p.containerType === 'tray') {
    out.containerType = p.containerType;
  }
  const qtyOut = Number(p.qtyOut);
  if (Number.isFinite(qtyOut) && qtyOut > 0) {
    out.qtyOut = Math.round(qtyOut);
  }
  const qtyReturned = Number(p.qtyReturned);
  if (Number.isFinite(qtyReturned) && qtyReturned > 0) {
    out.qtyReturned = Math.round(qtyReturned);
  }
  if (typeof p.activityText === 'string' && p.activityText.trim()) {
    out.activityText = p.activityText.trim().slice(0, 240);
  }
  if (typeof p.reminderTitle === 'string' && p.reminderTitle.trim()) {
    out.reminderTitle = p.reminderTitle.trim().slice(0, 80);
  }
  if (typeof p.reminderDetail === 'string' && p.reminderDetail.trim()) {
    out.reminderDetail = p.reminderDetail.trim().slice(0, 180);
  }

  return out;
}

function parseGeminiResult(rawJsonText: string): GeminiBrainResult | null {
  try {
    const cleaned = extractJsonString(rawJsonText);
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const reply = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
    if (!reply) return null;

    const spokenReply =
      typeof parsed.spokenReply === 'string' && parsed.spokenReply.trim()
        ? parsed.spokenReply.trim()
        : reply;
    const rawAction = typeof parsed.action === 'string' ? parsed.action.trim() : 'none';
    const action: GeminiBrainAction = VALID_ACTIONS.includes(rawAction as GeminiBrainAction)
      ? (rawAction as GeminiBrainAction)
      : 'none';
    const payload = sanitizePayload(parsed.payload);

    return { reply, spokenReply, action, payload };
  } catch {
    return null;
  }
}

/**
 * Calls the scoped Gemini AI brain (via direct Gemini REST API or optional proxy) with a
 * strict 7-second AbortController timeout. Returns `null` cleanly whenever unconfigured,
 * offline, rate-limited (HTTP 429), timed out, or malformed so BS Vaani falls back seamlessly.
 */
export async function askScopedGemini(
  params: AskScopedGeminiParams
): Promise<GeminiBrainResult | null> {
  const { apiKey, proxyUrl, model } = getGeminiConfig();
  if (!apiKey && !proxyUrl) {
    return null;
  }

  const cleanQuery = params.query.trim();
  if (!cleanQuery) return null;

  const locationLabel = params.userLocation
    ? localizePlaceLabel(
        params.userLocation.placeName,
        params.userLocation.district,
        params.userLocation.state,
        'en-IN'
      )
    : 'South India';

  const systemInstruction = buildSystemInstruction(params.lang, locationLabel, params.lastCrop);

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, GEMINI_TIMEOUT_MS);

  try {
    let response: Response;

    if (proxyUrl) {
      response = await fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: cleanQuery,
          lang: params.lang,
          location: locationLabel,
          lastCrop: params.lastCrop ?? null,
          systemInstruction,
          model,
        }),
        signal: controller.signal,
      });
    } else {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: cleanQuery }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 450,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      });
    }

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as Record<string, unknown>;

    // Support both direct Gemini REST response and pre-parsed proxy JSON response
    if (typeof data.reply === 'string') {
      return parseGeminiResult(JSON.stringify(data));
    }

    const candidates = Array.isArray(data.candidates)
      ? (data.candidates as { content?: { parts?: { text?: string }[] } }[])
      : [];
    const textPart = candidates[0]?.content?.parts?.find((part) => typeof part?.text === 'string')?.text;
    if (!textPart) {
      return null;
    }

    return parseGeminiResult(textPart);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const TRADE_BRIDGE_TRANSLATE_TIMEOUT_MS = 3500;

const TARGET_SCRIPT_RE: Partial<Record<VaaniLang, RegExp>> = {
  'kn-IN': /[\u0C80-\u0CFF]/,
  'te-IN': /[\u0C00-\u0C7F]/,
  'ta-IN': /[\u0B80-\u0BFF]/,
  'ml-IN': /[\u0D00-\u0D7F]/,
  'hi-IN': /[\u0900-\u097F]/,
};

const LANG_DISPLAY_NAMES: Record<VaaniLang, string> = {
  'en-IN': 'Indian English',
  'kn-IN': 'Kannada (ಕನ್ನಡ)',
  'kn-en': 'Kanglish (Kannada + English)',
  'te-IN': 'Telugu (తెలుగు)',
  'ta-IN': 'Tamil (தமிழ்)',
  'ml-IN': 'Malayalam (മലയാളം)',
  'hi-IN': 'Hindi (हिन्दी)',
};

function validateTranslatedTargetOutput(
  translated: string,
  sourceLang: VaaniLang,
  targetLang: VaaniLang,
  lockedNumbers?: number[]
): boolean {
  const clean = translated.trim();
  if (!clean) return false;

  // Verify target regional script is actually present when translating across scripts
  const targetScriptRe = TARGET_SCRIPT_RE[targetLang];
  if (targetScriptRe && sourceLang !== targetLang && !targetScriptRe.test(clean)) {
    return false;
  }

  // Verify all locked numeric values (quantities, rates, percentages) survived verbatim
  if (lockedNumbers && lockedNumbers.length > 0) {
    const normalizedDigits = normalizeIndicDigits(clean);
    for (const num of lockedNumbers) {
      if (!normalizedDigits.includes(String(num))) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Fast 3.5-second scoped Gemini translator for Border-Mandi trade negotiation
 * utterances. Locks extracted numbers & crop names so they are never mangled, validates
 * target-script fidelity, and returns `null` when unconfigured, offline, or invalid.
 */
export async function translateTradeUtteranceWithGemini(params: {
  utterance: string;
  speaker: 'seller' | 'buyer';
  sourceLang: VaaniLang;
  targetLang: VaaniLang;
  lockedCropLocalized?: string | null;
  lockedNumbers?: number[];
}): Promise<string | null> {
  const { apiKey, proxyUrl, model } = getGeminiConfig();
  if (!apiKey && !proxyUrl) return null;

  const clean = params.utterance.trim();
  if (!clean) return null;

  const sourceName = LANG_DISPLAY_NAMES[params.sourceLang] || 'the source language';
  const targetName = LANG_DISPLAY_NAMES[params.targetLang] || 'the target language';
  const targetRule = LANG_INSTRUCTIONS[params.targetLang] || LANG_INSTRUCTIONS['en-IN'];
  const locks = [
    params.lockedCropLocalized ? `Exact crop name in target language: "${params.lockedCropLocalized}".` : '',
    params.lockedNumbers && params.lockedNumbers.length > 0
      ? `Locked numbers that MUST appear verbatim in 0-9 digits: ${params.lockedNumbers.join(', ')}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const systemInstruction = [
    'You are a real-time Indian APMC mandi trade interpreter between a Seller and a Buyer.',
    `Translate the ${params.speaker.toUpperCase()}'s exact meaning faithfully and concisely (1-2 short natural spoken sentences) from ${sourceName} into ${targetName}.`,
    `TARGET LANGUAGE RULE: ${targetRule}`,
    'NEVER echo untranslated source-language text. Write the output ONLY in the target language script (keep prices/quantities in clear 0-9 digits).',
    locks,
    'NEVER invent rates, quantities, or crops that were not spoken. ZERO emojis. Return strict JSON: {"translation":"..."}',
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TRADE_BRIDGE_TRANSLATE_TIMEOUT_MS);

  try {
    let response: Response;
    if (proxyUrl) {
      response = await fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: clean,
          lang: params.targetLang,
          systemInstruction,
          model,
        }),
        signal: controller.signal,
      });
    } else {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: clean }] }],
          generationConfig: {
            temperature: 0.12,
            maxOutputTokens: 200,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      });
    }

    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;
    let jsonText = '';
    if (typeof data.translation === 'string') {
      const candidate = data.translation.trim();
      return validateTranslatedTargetOutput(candidate, params.sourceLang, params.targetLang, params.lockedNumbers)
        ? candidate
        : null;
    }
    if (typeof data.reply === 'string') {
      const candidate = data.reply.trim();
      return validateTranslatedTargetOutput(candidate, params.sourceLang, params.targetLang, params.lockedNumbers)
        ? candidate
        : null;
    }
    const candidates = Array.isArray(data.candidates)
      ? (data.candidates as { content?: { parts?: { text?: string }[] } }[])
      : [];
    jsonText = candidates[0]?.content?.parts?.find((part) => typeof part?.text === 'string')?.text || '';
    if (!jsonText) return null;

    const parsed = JSON.parse(extractJsonString(jsonText)) as Record<string, unknown>;
    const translated =
      typeof parsed.translation === 'string'
        ? parsed.translation.trim()
        : typeof parsed.reply === 'string'
          ? parsed.reply.trim()
          : '';
    if (
      !validateTranslatedTargetOutput(
        translated,
        params.sourceLang,
        params.targetLang,
        params.lockedNumbers
      )
    ) {
      return null;
    }
    return translated;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface CowDungVisionResult {
  score: 1 | 2 | 3 | 4 | 5;
  undigestedGrain: boolean;
  summary: string;
  actionTip: string;
}

const DUNG_VISION_TIMEOUT_MS = 9000;

/**
 * Multimodal Gemini Vision cow-dung consistency scorer (1-5) & undigested-grain detector.
 * Uses a strict 9-second AbortController timeout and returns `null` whenever unconfigured,
 * offline, timed out, rate-limited, or malformed so callers fall back seamlessly to the
 * 100% offline 1-5 visual selector.
 */
export async function analyzeCowDungPhotoWithGemini(
  base64Image: string,
  mimeType: string,
  lang: VaaniLang
): Promise<CowDungVisionResult | null> {
  const { apiKey, proxyUrl, model } = getGeminiConfig();
  if (!apiKey && !proxyUrl) return null;

  const cleanBase64 = base64Image.replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64) return null;
  const safeMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';
  const langRule = LANG_INSTRUCTIONS[lang] || LANG_INSTRUCTIONS['en-IN'];

  const systemInstruction = [
    'You are an Indian rural dairy cattle nutritionist scoring fresh cow/buffalo dung (manure) photos on the standard 1-to-5 dairy manure scoring scale.',
    'STRICT SCOPE: Analyze ONLY cattle/buffalo dung consistency and visible undigested grain/fiber particles. If the image is clearly not cattle manure, still pick the closest conservative score (3) and politely advise retaking a clear close-up photo of fresh dung in daylight.',
    'SCORING SCALE: 1 = watery/liquid diarrhea (urgent vet check), 2 = loose/runny splashy pat (<1.5 cm, lush green excess or early rumen acidosis/SARA), 3 = ideal soft dome (~2 cm pad with concentric rings, optimal digestion), 4 = thick/stiff stacked (>3 cm, low water or protein/green fodder), 5 = hard firm stacked balls (dehydration/dry-straw imbalance).',
    `LANGUAGE RULE: ${langRule}`,
    'VOICE-FRIENDLY STYLE: Keep "summary" (1-2 short sentences) and "actionTip" (1-2 short practical village dairy steps) smooth to read aloud with ZERO emojis and ZERO markdown symbols.',
    'RETURN STRICT JSON ONLY matching this exact schema:',
    '{"score":1,"undigestedGrain":false,"summary":"...","actionTip":"..."}',
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DUNG_VISION_TIMEOUT_MS);

  try {
    let response: Response;
    if (proxyUrl) {
      response = await fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'dung_vision',
          lang,
          mimeType: safeMime,
          base64Image: cleanBase64,
          systemInstruction,
          model,
        }),
        signal: controller.signal,
      });
    } else {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: safeMime,
                    data: cleanBase64,
                  },
                },
                {
                  text: 'Score this cattle dung photo from 1 to 5, check for undigested grain, and return strict JSON.',
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.15,
            maxOutputTokens: 320,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      });
    }

    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;

    let rawJsonText = '';
    if (typeof data.score === 'number' && typeof data.summary === 'string') {
      rawJsonText = JSON.stringify(data);
    } else {
      const candidates = Array.isArray(data.candidates)
        ? (data.candidates as { content?: { parts?: { text?: string }[] } }[])
        : [];
      rawJsonText =
        candidates[0]?.content?.parts?.find((part) => typeof part?.text === 'string')?.text || '';
    }
    if (!rawJsonText) return null;

    const parsed = JSON.parse(extractJsonString(rawJsonText)) as Record<string, unknown>;
    const rawScore = Math.round(Number(parsed.score));
    if (!Number.isFinite(rawScore) || rawScore < 1 || rawScore > 5) return null;
    const score = rawScore as 1 | 2 | 3 | 4 | 5;
    const undigestedGrain = Boolean(parsed.undigestedGrain);
    const summary = typeof parsed.summary === 'string' ? parsed.summary.trim() : '';
    const actionTip = typeof parsed.actionTip === 'string' ? parsed.actionTip.trim() : '';
    if (!summary || !actionTip) return null;

    return {
      score,
      undigestedGrain,
      summary,
      actionTip,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface ProduceFreshnessVisionResult {
  item: string;
  freshnessGrade: 'fresh' | 'use_soon' | 'avoid';
  buyingTip: string;
  storageTip: string;
}

const PRODUCE_FRESHNESS_TIMEOUT_MS = 8000;

/**
 * Multimodal Gemini Vision fruit/vegetable freshness inspector for Customer Hub.
 * Strictly guarded by an 8-second AbortController timeout; returns `null` cleanly
 * whenever unconfigured, offline, timed out, or malformed so callers fall back
 * seamlessly to the 100% offline 25-crop freshness guide.
 */
export async function analyzeProduceFreshnessWithGemini(
  base64Image: string,
  mimeType: string,
  lang: VaaniLang
): Promise<ProduceFreshnessVisionResult | null> {
  const { apiKey, proxyUrl, model } = getGeminiConfig();
  if (!apiKey && !proxyUrl) return null;

  const cleanBase64 = base64Image.replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64) return null;
  const safeMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';
  const langRule = LANG_INSTRUCTIONS[lang] || LANG_INSTRUCTIONS['en-IN'];

  const systemInstruction = [
    'You are an Indian household vegetable and fruit freshness expert inspecting a photo taken at a market stall or kitchen.',
    'STRICT SCOPE: Identify the visible vegetable/fruit, assess visual freshness (firmness, skin sheen, bruising, wilting, mold, unnatural artificial polish/dye signs), and give practical buying & home storage tips.',
    'FRESHNESS GRADE VALUES: "fresh" (crisp, firm, good for 3+ days), "use_soon" (ripe/soft, cook within 1-2 days), or "avoid" (moldy, rotten, mushy, heavily damaged).',
    `LANGUAGE RULE: ${langRule}`,
    'VOICE-FRIENDLY STYLE: Keep "buyingTip" and "storageTip" concise (1-2 short sentences each), smooth for TTS, with ZERO emojis and ZERO markdown symbols.',
    'RETURN STRICT JSON ONLY matching this exact schema:',
    '{"item":"...","freshnessGrade":"fresh|use_soon|avoid","buyingTip":"...","storageTip":"..."}',
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PRODUCE_FRESHNESS_TIMEOUT_MS);

  try {
    let response: Response;
    if (proxyUrl) {
      response = await fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'produce_freshness_vision',
          lang,
          mimeType: safeMime,
          base64Image: cleanBase64,
          systemInstruction,
          model,
        }),
        signal: controller.signal,
      });
    } else {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: safeMime,
                    data: cleanBase64,
                  },
                },
                {
                  text: 'Inspect this produce photo for freshness grade, buying tip, and kitchen storage tip. Return strict JSON.',
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.15,
            maxOutputTokens: 320,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      });
    }

    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;

    let rawJsonText = '';
    if (typeof data.item === 'string' && typeof data.freshnessGrade === 'string') {
      rawJsonText = JSON.stringify(data);
    } else {
      const candidates = Array.isArray(data.candidates)
        ? (data.candidates as { content?: { parts?: { text?: string }[] } }[])
        : [];
      rawJsonText =
        candidates[0]?.content?.parts?.find((part) => typeof part?.text === 'string')?.text || '';
    }
    if (!rawJsonText) return null;

    const parsed = JSON.parse(extractJsonString(rawJsonText)) as Record<string, unknown>;
    const item = typeof parsed.item === 'string' ? parsed.item.trim() : '';
    const rawGrade = typeof parsed.freshnessGrade === 'string' ? parsed.freshnessGrade.trim().toLowerCase() : '';
    const freshnessGrade: 'fresh' | 'use_soon' | 'avoid' =
      rawGrade === 'avoid' ? 'avoid' : rawGrade === 'use_soon' ? 'use_soon' : 'fresh';
    const buyingTip = typeof parsed.buyingTip === 'string' ? parsed.buyingTip.trim() : '';
    const storageTip = typeof parsed.storageTip === 'string' ? parsed.storageTip.trim() : '';

    if (!item || !buyingTip || !storageTip) return null;
    return {
      item,
      freshnessGrade,
      buyingTip,
      storageTip,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
