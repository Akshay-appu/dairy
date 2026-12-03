import { VaaniLang } from './types';

// --- Unicode Script Detectors ---
const KANNADA_SCRIPT_RE = /[\u0C80-\u0CFF]/;
const TELUGU_SCRIPT_RE = /[\u0C00-\u0C7F]/;
const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/;
const MALAYALAM_SCRIPT_RE = /[\u0D00-\u0D7F]/;
const DEVANAGARI_SCRIPT_RE = /[\u0900-\u097F]/;

// --- Romanized Regional Language Markers ---
// Strong markers (score = 2, unmistakable single word) vs standard markers (score = 1)
const KN_STRONG = new Set([
  'ivattu', 'indina', 'yenu', 'yenide', 'estu', 'eshtu', 'havamana', 'haudu', 'howdu',
  'beda', 'nanna', 'hege', 'yaava', 'madi', 'maadi', 'kodi', 'togo', 'solpa', 'swalpa',
  'gottu', 'illandre', 'matadi', 'maatanadi', 'simpadane', 'bithane', 'hattirada',
  'beligge', 'sanje', 'naale', 'indu', 'namaskara', 'naanu', 'nimma', 'kelabahudu',
  'torisi', 'helu', 'heli', 'bele', 'bisilu', 'gaali', 'baadige', 'kharchu', 'maarata',
]);
const KN_STANDARD = new Set([
  'male', 'ide', 'illa', 'alli', 'illi', 'mattu', 'athava', 'bagge', 'ge', 'nalli',
  'jaasti', 'kadime', 'ottu', 'lekka', 'udri',
]);

const HI_STRONG = new Set([
  'aaj', 'kya', 'kitna', 'kitne', 'mausam', 'barish', 'bhav', 'batao', 'bataye',
  'kaisa', 'kaise', 'mera', 'meri', 'haan', 'nahi', 'nahin', 'chahiye', 'fasal',
  'bima', 'karo', 'bolo', 'paise', 'kharcha', 'becha', 'kharida', 'namaste',
  'yojana', 'chhidkav', 'buvai', 'garmi', 'hawa', 'bhada', 'hisab', 'ruko',
]);
const HI_STANDARD = new Set([
  'hai', 'hain', 'mein', 'me', 'ka', 'ki', 'ke', 'ko', 'se', 'par', 'aur', 'hum',
  'udhaar', 'udhar', 'khata', 'mandi', 'galla', 'baaki',
]);

const TE_STRONG = new Set([
  'eroju', 'eeeroju', 'entha', 'ela', 'undi', 'dhara', 'varsham', 'cheppu', 'cheppandi',
  'avunu', 'vaddu', 'naa', 'vatavaranam', 'panta', 'rythu', 'matladu', 'namaskaram',
  'pichikari', 'vittanam', 'sameepa', 'repu', 'udayam', 'sayantram', 'aapu',
]);
const TE_STANDARD = new Set([
  'lo', 'ki', 'ku', 'gurinchi', 'chupinchu', 'dharalu', 'enda', 'gaali', 'baki',
]);

const TA_STRONG = new Set([
  'inniku', 'indraiya', 'evlo', 'evvalavu', 'eppadi', 'irukku', 'vilai', 'mazhai',
  'sollu', 'sollunga', 'aama', 'aamam', 'venda', 'vendam', 'enna', 'vanilai',
  'payir', 'pesu', 'pesunga', 'kodu', 'vanakkam', 'naalai', 'kaalai', 'maalai', 'niruthu',
]);
const TA_STANDARD = new Set([
  'la', 'ku', 'patti', 'kaattu', 'veyil', 'kaatru', 'paakki', 'thittam',
]);

const ML_STRONG = new Set([
  'innathe', 'ethra', 'engane', 'undo', 'vila', 'mazha', 'parayu', 'athe', 'venda',
  'entha', 'kalavastha', 'krishi', 'namaskaram', 'nale', 'ravile', 'vaikittu',
  'kanikku', 'nirthu', 'nirthuka', 'vilappana', 'chelavu',
]);
const ML_STANDARD = new Set([
  'aanu', 'undu', 'illa', 'kurichu', 'njan', 'ente', 'choodu', 'kaattu',
]);

const ENGLISH_FUNCTION_WORDS = new Set([
  'what', 'whats', "what's", 'how', 'when', 'where', 'which', 'why', 'who',
  'today', 'todays', "today's", 'tomorrow', 'yesterday', 'weather', 'rain', 'wind',
  'price', 'prices', 'rate', 'rates', 'market', 'markets', 'nearby', 'compare',
  'save', 'show', 'check', 'tell', 'give', 'list', 'open', 'set', 'add', 'log',
  'my', 'the', 'is', 'are', 'was', 'were', 'in', 'for', 'to', 'of', 'on', 'at', 'with',
  'about', 'please', 'can', 'you', 'me', 'this', 'that', 'should', 'would', 'could',
  'bought', 'spent', 'sold', 'paid', 'earned', 'expense', 'income', 'sale', 'profit',
  'auction', 'bid', 'split', 'tempo', 'crates', 'crate', 'quintal', 'quintals',
  'spoilage', 'shield', 'window', 'board', 'credit', 'pending', 'balance', 'balances',
  'scheme', 'guide', 'spray', 'spraying', 'sowing', 'reminder', 'diary', 'logs',
  'hello', 'hi', 'good', 'morning', 'evening', 'thank', 'thanks',
]);

function tokenizeLower(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[.,?!।;:'"()₹/%@\-–—]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Recognizes explicit voice/text requests to switch BS Vaani's active language
 * (e.g., "speak in kannada", "hindi mein bolo", "talk in telugu", "english plus kannada").
 */
export function detectExplicitLanguageSwitch(rawText: string): VaaniLang | null {
  const clean = rawText.trim().toLowerCase();
  if (!clean) return null;

  // Bilingual English + Kannada
  if (
    /\b(english\s*(?:\+|plus|and|&)\s*kannada|kannada\s*(?:\+|plus|and|&)\s*english|kanglish)\b/i.test(
      clean
    )
  ) {
    return 'kn-en';
  }

  const switchVerbRe =
    /\b(speak|talk|reply|switch|change|use|turn|set|bolo|bolna|baat|matadi|maatanadi|heli|matladu|cheppu|pesu|pesunga|parayu|in|to)\b|ಮಾತನಾಡಿ|ಹೇಳಿ|ಬದಲಿಸಿ|माँ|बोलो|बात|మాట్లాడు|చెప్పు|பேசு|சொல்|പറയൂ|സംസാരിക്കൂ/i;

  const words = tokenizeLower(clean);
  const isShortLangOnly = words.length <= 2;

  if ((switchVerbRe.test(clean) || isShortLangOnly) && (/\bkannada\b/.test(clean) || /ಕನ್ನಡ/.test(clean))) {
    // Avoid hijacking "kannada news" or long non-switch sentences
    if (words.length <= 6) return 'kn-IN';
  }
  if ((switchVerbRe.test(clean) || isShortLangOnly) && (/\btelugu\b/.test(clean) || /తెలుగు/.test(clean))) {
    if (words.length <= 6) return 'te-IN';
  }
  if ((switchVerbRe.test(clean) || isShortLangOnly) && (/\btamil\b/.test(clean) || /தமிழ்/.test(clean))) {
    if (words.length <= 6) return 'ta-IN';
  }
  if ((switchVerbRe.test(clean) || isShortLangOnly) && (/\bmalayalam\b/.test(clean) || /മലയാളം/.test(clean))) {
    if (words.length <= 6) return 'ml-IN';
  }
  if ((switchVerbRe.test(clean) || isShortLangOnly) && (/\bhindi\b/.test(clean) || /हिन्दी|हिंदी/.test(clean))) {
    if (words.length <= 6) return 'hi-IN';
  }
  if ((switchVerbRe.test(clean) || isShortLangOnly) && /\benglish\b/.test(clean)) {
    if (words.length <= 6) return 'en-IN';
  }

  return null;
}

export function buildLanguageSwitchConfirmation(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN':
      return 'ಸರಿ! ಇನ್ನು ಮುಂದೆ ನಾನು ಕನ್ನಡದಲ್ಲಿಯೇ ಉತ್ತರಿಸುತ್ತೇನೆ. ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಕೇಳಿ.';
    case 'kn-en':
      return 'Sure! Eega naanu English mattu ಕನ್ನಡ eradarallu reply maaduttene. Nimma prashne keli.';
    case 'te-IN':
      return 'సరే! ఇకపై నేను తెలుగులోనే సమాధానం చెబుతాను. మీ ప్రశ్న అడగండి.';
    case 'ta-IN':
      return 'சரி! இனிமேல் நான் தமிழிலேயே பதிலளிப்பேன். உங்கள் கேள்வியைக் கேளுங்கள்.';
    case 'ml-IN':
      return 'ശരി! ഇനി മുതൽ ഞാൻ മലയാളത്തിൽ തന്നെ മറുപടി നൽകാം. നിങ്ങളുടെ ചോദ്യം ചോദിക്കൂ.';
    case 'hi-IN':
      return 'ठीक है! अब से मैं हिन्दी में ही जवाब दूँगी। अपना सवाल पूछिए।';
    default:
      return 'Sure! I have switched to English and will reply in English now. How can I help you?';
  }
}

/**
 * Recognizes spoken/typed pause or stop-listening commands across all 7 languages.
 */
export function isStopListeningCommand(rawText: string): boolean {
  const clean = rawText.trim().toLowerCase().replace(/[.?!।,]+$/g, '').trim();
  if (!clean) return false;
  if (clean.split(/\s+/).length > 5) return false;
  return /^(?:stop\s+listening|pause\s+listening|pause\s+vaani|stop\s+vaani|turn\s+off\s+mic|mic\s+off|mute\s+mic|quiet|silence|ನಿಲ್ಲಿಸು|ನಿಲ್ಲಿಸಿ|ಮೈಕ್\s+ನಿಲ್ಲಿಸಿ|ఆపు|ఆపండి|நிறுத்து|நிறுத்துங்கள்|നിർത്തുക|നിർത്തൂ|रुक\s+जाओ|सुनना\s+बंद\s+करो|वाणी\s+रुको|माइक\s+बंद)$/i.test(
    clean
  );
}

/**
 * Automatically detects the user's language from native Indian scripts,
 * romanized Indian regional speech (when STT runs in en-IN), or English.
 * Preserves `fallbackLang` for short/ambiguous inputs like "440", "yes", or "tomato".
 */
export function detectUserLanguage(text: string, fallbackLang: VaaniLang): VaaniLang {
  const raw = text.trim();
  if (!raw) return fallbackLang;

  // 1. Explicit language switch always wins
  const explicit = detectExplicitLanguageSwitch(raw);
  if (explicit) return explicit;

  // 2. Native Indian Unicode Script Detection (highest priority)
  if (KANNADA_SCRIPT_RE.test(raw)) {
    const tokens = raw.split(/\s+/).filter((tok) => /[a-zA-Z\u0C80-\u0CFF]/.test(tok));
    const latinTokens = tokens.filter(
      (tok) => /[a-zA-Z]{2,}/.test(tok) && !KANNADA_SCRIPT_RE.test(tok)
    );
    if (tokens.length >= 2 && latinTokens.length / tokens.length >= 0.35) {
      return 'kn-en';
    }
    return 'kn-IN';
  }
  if (TELUGU_SCRIPT_RE.test(raw)) return 'te-IN';
  if (TAMIL_SCRIPT_RE.test(raw)) return 'ta-IN';
  if (MALAYALAM_SCRIPT_RE.test(raw)) return 'ml-IN';
  if (DEVANAGARI_SCRIPT_RE.test(raw)) return 'hi-IN';

  // 3. Romanized Indian Speech & English Scoring
  const tokens = tokenizeLower(raw);
  if (tokens.length === 0) return fallbackLang;

  let knScore = 0;
  let hiScore = 0;
  let teScore = 0;
  let taScore = 0;
  let mlScore = 0;
  let enCount = 0;

  for (const tok of tokens) {
    if (KN_STRONG.has(tok)) knScore += 2;
    else if (KN_STANDARD.has(tok)) knScore += 1;

    if (HI_STRONG.has(tok)) hiScore += 2;
    else if (HI_STANDARD.has(tok)) hiScore += 1;

    if (TE_STRONG.has(tok)) teScore += 2;
    else if (TE_STANDARD.has(tok)) teScore += 1;

    if (TA_STRONG.has(tok)) taScore += 2;
    else if (TA_STANDARD.has(tok)) taScore += 1;

    if (ML_STRONG.has(tok)) mlScore += 2;
    else if (ML_STANDARD.has(tok)) mlScore += 1;

    if (ENGLISH_FUNCTION_WORDS.has(tok)) enCount += 1;
  }

  const regionalScores: { lang: VaaniLang; score: number }[] = [
    { lang: 'kn-IN', score: knScore },
    { lang: 'hi-IN', score: hiScore },
    { lang: 'te-IN', score: teScore },
    { lang: 'ta-IN', score: taScore },
    { lang: 'ml-IN', score: mlScore },
  ];
  regionalScores.sort((a, b) => b.score - a.score);

  const top = regionalScores[0];
  if (top.score >= 2) {
    if (top.lang === 'kn-IN' && enCount >= 2) {
      return 'kn-en';
    }
    return top.lang;
  }

  // Clear English utterance with zero regional markers
  const maxRegional = top.score;
  if (enCount >= 2 && maxRegional === 0) {
    return 'en-IN';
  }

  // Short or ambiguous inputs ("440", "yes", "tomato", "ok") preserve fallbackLang
  return fallbackLang;
}
