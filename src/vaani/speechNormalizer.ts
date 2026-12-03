/**
 * Speech accuracy normalizer for code-mixed Indian agricultural & trade speech
 * (Kanglish, Hinglish, Tanglish, and common Android/Web STT phonetic errors).
 */

export const VAANI_CONTEXTUAL_STRINGS: string[] = [
  'BS Vaani',
  'Tomato',
  'Onion',
  'Potato',
  'Green Chilli',
  'Beans',
  'Carrot',
  'Cabbage',
  'Banana',
  'Mango',
  'Grapes',
  'Pomegranate',
  'Papaya',
  'Coconut',
  'Watermelon',
  'Ragi',
  'Paddy',
  'Groundnut',
  'Tur Dal',
  'Kolar APMC',
  'Chikkaballapur APMC',
  'Yeshwanthpur APMC',
  'KR Market',
  'Mandya APMC',
  'Mysuru APMC',
  'Tumakuru APMC',
  'Hubballi APMC',
  'Kalaburagi APMC',
  'Madanapalle APMC',
  'Chittoor Market',
  'Bowenpally',
  'Hosur Market',
  'Krishnagiri Market',
  'Koyambedu',
  'Coimbatore Uzhavar Sandhai',
  'Ernakulam Market',
  'Kozhikode Market',
  'Karahalli',
  'Bangarapet',
  'Rate Board',
  'APMC',
  'Mandi',
  'Mandi Patti',
  'Patti',
  'PM-KISAN',
  'PMFBY',
  'KCC',
  'Kisan Credit Card',
  'Krishi Bhagya',
  'Fasal Bima',
  'Galla',
  'Khata',
  'Udhaar',
  'Credit',
  'Witness',
  'Auction',
  'Bid',
  'Break-even',
  'Spoilage Shield',
  '3-Window',
  'Tempo Pool',
  'Split-Load Tempo',
  'Talking Patti',
  'Confirm',
  'Rate Book',
  'quintal',
  'crate',
  'crates',
  'bag',
  'bags',
  'commission',
  'hamali',
  'transport',
  'urea',
  'DAP',
  'spraying',
  'sowing',
  'blight',
  'havamana',
  'mausam',
  'vanilai',
];

const PHRASE_REPLACEMENTS: [RegExp, string][] = [
  [/\bp\s*\.?\s*m\s*\.?\s*-?\s*k+i+s+h*a+n+\b/gi, 'pm-kisan'],
  [/\bpm\s*-?\s*k+i+s+h*a+n+\b/gi, 'pm-kisan'],
  [/\bpmkissan\b|\bpmkishan\b|\bpmkisaan\b/gi, 'pm-kisan'],
  [/\bfas[ai]l\s+b[eh]+ma\b/gi, 'fasal bima'],
  [/\bkr[iu]shi\s+bhag[iy]a\b/gi, 'krishi bhagya'],
  [/\bkis[sa]+n\s+credit\s+card\b/gi, 'kcc'],
  [/\brate\s*-?\s*book\b|\brat\s+book\b|\bred\s+book\b/gi, 'rate book'],
  [/\bmand[iy]\s+pat+[iy]+\b/gi, 'mandi patti'],
  [/\bgal+a\s+total\b|\btoday'?s?\s+gal+a\b/gi, 'galla total'],
  [/\bpending\s+k+h*a+t+h*a+\b|\bk+h*a+t+h*a+\s+balance\b/gi, 'pending khata'],
  [/\bleaf\s+curl\b/gi, 'leaf curl'],
  [/\btur\s+dal\b|\btoor\s+dal\b|\btogari\s+bele\b/gi, 'tur dal'],
];

const TOKEN_SYNONYMS: Record<string, string> = {
  // Crops (Kanglish / Hinglish / Tanglish / phonetic)
  tamoto: 'tomato',
  tamato: 'tomato',
  tometo: 'tomato',
  tomatoe: 'tomato',
  tomatoes: 'tomato',
  tamatar: 'tomato',
  tamater: 'tomato',
  thakkali: 'tomato',
  takkali: 'tomato',
  oniyan: 'onion',
  onions: 'onion',
  pyaz: 'onion',
  pyaj: 'onion',
  pyaaz: 'onion',
  kanda: 'onion',
  eerulli: 'onion',
  irulli: 'onion',
  vengayam: 'onion',
  poteto: 'potato',
  potatos: 'potato',
  potatoes: 'potato',
  aloo: 'potato',
  alu: 'potato',
  batata: 'potato',
  alugadde: 'potato',
  urulaikizhangu: 'potato',
  raggi: 'ragi',
  raagi: 'ragi',
  kelvaragu: 'ragi',
  padi: 'paddy',
  paddi: 'paddy',
  bhatta: 'paddy',
  dhan: 'paddy',
  dhaan: 'paddy',
  grounnut: 'groundnut',
  groundnuts: 'groundnut',
  peanut: 'groundnut',
  peanuts: 'groundnut',
  kadalekai: 'groundnut',
  shenga: 'groundnut',
  moongfali: 'groundnut',
  mungfali: 'groundnut',
  verkadalai: 'groundnut',
  toor: 'tur',
  tuvar: 'tur',
  togari: 'tur',
  arhar: 'tur',
  thuvarai: 'tur',
  kandulu: 'tur',
  thuvara: 'tur',
  mirchi: 'chilli',
  pachimirchi: 'chilli',
  menasinakayi: 'chilli',
  milagai: 'chilli',
  pachamulaku: 'chilli',
  hurulikayi: 'beans',
  chikkudu: 'beans',
  gajar: 'carrot',
  gajjari: 'carrot',
  elekosu: 'cabbage',
  muttaikose: 'cabbage',
  pattagobhi: 'cabbage',
  balehannu: 'banana',
  aratipandu: 'banana',
  vazhaipazham: 'banana',
  kela: 'banana',
  mavinahannu: 'mango',
  mamidi: 'mango',
  maampazham: 'mango',
  drakshi: 'grapes',
  draksha: 'grapes',
  thiratchai: 'grapes',
  munthiri: 'grapes',
  angoor: 'grapes',
  dalimbe: 'pomegranate',
  danimma: 'pomegranate',
  mathulai: 'pomegranate',
  anar: 'pomegranate',
  parangi: 'papaya',
  boppai: 'papaya',
  pappali: 'papaya',
  papita: 'papaya',
  tengu: 'coconut',
  tenginakayi: 'coconut',
  kobbari: 'coconut',
  thengai: 'coconut',
  thenga: 'coconut',
  nariyal: 'coconut',
  kallangadi: 'watermelon',
  puchakaya: 'watermelon',
  tharpoosani: 'watermelon',
  tarbooz: 'watermelon',

  // Trade, Retail & Wholesaler terms
  gala: 'galla',
  gaala: 'galla',
  galla: 'galla',
  kata: 'khata',
  katha: 'khata',
  khatha: 'khata',
  khaata: 'khata',
  udhar: 'udhaar',
  udhaari: 'udhaar',
  udhari: 'udhaar',
  baki: 'khata',
  baaki: 'khata',
  pati: 'patti',
  patty: 'patti',
  patti: 'patti',
  quintel: 'quintal',
  quintals: 'quintal',
  kwintal: 'quintal',
  kuntal: 'quintal',
  qtl: 'quintal',
  crat: 'crate',
  crates: 'crate',
  krat: 'crate',
  krates: 'crate',
  kret: 'crate',
  bags: 'bag',
  bori: 'bag',
  boris: 'bag',
  gunny: 'bag',
  boxes: 'box',
  comission: 'commission',
  commision: 'commission',
  comm: 'commission',
  kamishan: 'commission',
  dalali: 'commission',
  arhat: 'commission',
  hamaali: 'hamali',
  coolie: 'hamali',
  kuli: 'hamali',
  bhada: 'transport',
  bhaada: 'transport',
  transpot: 'transport',
  tempo: 'transport',
  lorry: 'transport',
  freight: 'transport',
  ratebook: 'rate book',

  // Weather & Farming
  havamana: 'weather',
  havaman: 'weather',
  hawamana: 'weather',
  mausam: 'weather',
  mosam: 'weather',
  mausum: 'weather',
  vanilai: 'weather',
  vaanilai: 'weather',
  barish: 'rain',
  baarish: 'rain',
  mazhai: 'rain',
  sprey: 'spray',
  spary: 'spray',
  simpadane: 'spray',
  chidkav: 'spray',
  soing: 'sowing',
  bithane: 'sowing',
  buvai: 'sowing',
  buwai: 'sowing',
  blite: 'blight',
  bligt: 'blight',
  yuria: 'urea',
  uriya: 'urea',
  uria: 'urea',
  dairi: 'diary',
  dairy: 'diary',
  diari: 'diary',

  // Schemes
  kissan: 'kisan',
  kisaan: 'kisan',
  kishan: 'kisan',
  yojna: 'yojana',
  yojan: 'yojana',
  subcidy: 'subsidy',
  subsidee: 'subsidy',
  beema: 'bima',
  bhima: 'bima',

  // Finance / Ledger verbs
  expence: 'expense',
  expences: 'expense',
  expenses: 'expense',
  kharcha: 'expense',
  kharch: 'expense',
  kharchu: 'expense',
  spant: 'spent',
  spended: 'spent',
  saled: 'sold',
  becha: 'sold',
  marata: 'sold',
};

const FUZZY_CANONICAL_VOCAB: string[] = [
  'tomato',
  'onion',
  'potato',
  'paddy',
  'groundnut',
  'weather',
  'forecast',
  'spoilage',
  'mandi',
  'price',
  'market',
  'kisan',
  'yojana',
  'subsidy',
  'insurance',
  'scheme',
  'galla',
  'khata',
  'udhaar',
  'patti',
  'quintal',
  'crate',
  'commission',
  'transport',
  'hamali',
  'diary',
  'expense',
  'income',
  'spray',
  'spraying',
  'sowing',
  'blight',
  'fertilizer',
  'pesticide',
  'reminder',
];

const FUZZY_STOPWORDS = new Set([
  'today',
  'todays',
  'about',
  'hello',
  'please',
  'check',
  'water',
  'money',
  'month',
  'morning',
  'evening',
  'tomorrow',
  'yesterday',
  'recent',
  'pending',
  'total',
  'balance',
  'farmer',
  'spent',
  'bought',
  'weeks',
  'weekly',
  'field',
  'leaves',
  'plant',
  'plants',
  'guide',
  'window',
  'sales',
  'retail',
  'wholesale',
  'rupees',
  'calculation',
  'calculate',
  'crickets',
  'cricket',
  'movie',
  'movies',
  'music',
  'songs',
  'story',
  'politics',
  'score',
  'match',
  'dinner',
  'lunch',
]);

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j += 1) {
      prev[j] = curr[j];
    }
  }
  return prev[n];
}

export function fuzzyMatchDomainToken(token: string): string | null {
  const clean = token.toLowerCase();
  if (clean.length < 5 || !/^[a-z]+$/.test(clean) || FUZZY_STOPWORDS.has(clean)) {
    return null;
  }
  if (FUZZY_CANONICAL_VOCAB.includes(clean)) {
    return clean;
  }

  const maxDist = clean.length >= 6 ? 2 : 1;
  let bestWord: string | null = null;
  let bestDist = maxDist + 1;

  for (const candidate of FUZZY_CANONICAL_VOCAB) {
    if (Math.abs(candidate.length - clean.length) > maxDist) {
      continue;
    }
    const dist = levenshteinDistance(clean, candidate);
    if (dist <= maxDist && dist < bestDist) {
      bestDist = dist;
      bestWord = candidate;
    }
  }
  return bestWord;
}

/**
 * Normalizes code-mixed Indian agricultural & mandi speech for reliable intent
 * routing, crop matching, and deterministic calculation without altering non-Latin scripts.
 */
export function normalizeSpeechQuery(raw: string): string {
  let text = raw.toLowerCase().trim();
  if (!text) return '';

  for (const [pattern, replacement] of PHRASE_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }

  // Replace ASCII/Latin tokens while preserving numbers, symbols (@, %, ₹), and Indic scripts
  text = text.replace(/[a-z]+/g, (word) => {
    const direct = TOKEN_SYNONYMS[word];
    if (direct) return direct;
    const fuzzy = fuzzyMatchDomainToken(word);
    return fuzzy ?? word;
  });

  return text.replace(/\s+/g, ' ').trim();
}
