export type VaaniLang =
  | 'en-IN'
  | 'kn-IN'
  | 'kn-en'
  | 'te-IN'
  | 'ta-IN'
  | 'ml-IN'
  | 'hi-IN';

export type VaaniRole = 'farmer' | 'retail' | 'wholesaler' | 'market';

export type TrustBadge =
  | 'ready'
  | 'live_api'
  | 'local_ledger'
  | 'govt_source'
  | 'calculator'
  | 'sample_rate'
  | 'offline_cache'
  | 'guardrail';

export type VaaniIntent =
  | 'weather'
  | 'mandi'
  | 'nearby_markets'
  | 'rate_board'
  | 'scheme'
  | 'guide'
  | 'reminder'
  | 'ledger'
  | 'patti_calc'
  | 'quick_entry'
  | 'ambiguous'
  | 'out_of_scope';

export interface SourceCitation {
  name: string;
  url: string;
}

export interface KnowledgeDoc {
  id: string;
  category: 'scheme' | 'guide';
  title: string;
  keywords: string[];
  answers: Record<VaaniLang, string>;
  sourceName: string;
  sourceUrl: string;
}

export interface SouthIndianMarket {
  id: string;
  name: string;
  district: string;
  state: string;
  lat: number;
  lon: number;
}

export interface MandiMarketQuote {
  marketId: string;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
}

export interface MandiRecord {
  id: string;
  crop: string;
  category: 'vegetable' | 'fruit' | 'staple';
  aliases: string[];
  unit: string;
  updatedAt: string;
  /** Default primary market fields kept for backward compatibility */
  market: string;
  state: string;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  /** Per-APMC quotes across South Indian markets */
  quotes: MandiMarketQuote[];
}

export interface SuggestedReminder {
  title: string;
  detail: string;
  recommendedTime: string;
}

export interface SuggestedFinanceEntry {
  type: 'expense' | 'income';
  amount: number;
  category: string;
  date: string;
  notes: string;
}

export interface VaaniLocation {
  latitude: number;
  longitude: number;
  placeName: string;
  district: string;
  state: string;
  displayLabel: string;
  autoLang: VaaniLang;
  source: 'gps' | 'geocode' | 'cache' | 'default';
  updatedAtIso: string;
}

export interface VaaniReply {
  intent: VaaniIntent;
  text: string;
  spokenText: string;
  sources: SourceCitation[];
  trustBadge: TrustBadge;
  suggestedReminder?: SuggestedReminder;
  suggestedFinanceEntry?: SuggestedFinanceEntry;
  disambiguationOptions?: string[];
  isFallback?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  spokenText?: string;
  timestamp: string;
  trustBadge?: TrustBadge;
  sources?: SourceCitation[];
  suggestedReminder?: SuggestedReminder;
  suggestedFinanceEntry?: SuggestedFinanceEntry;
  disambiguationOptions?: string[];
  isFallback?: boolean;
}

/** Maps VaaniLang (including Kanglish `kn-en`) to a valid BCP-47 speech locale for STT/TTS. */
export function toSpeechLocale(lang: VaaniLang): string {
  if (lang === 'kn-en') return 'en-IN';
  return lang;
}
