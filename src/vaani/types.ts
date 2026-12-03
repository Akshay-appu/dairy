export type VaaniLang = 'en-IN' | 'kn-IN' | 'hi-IN' | 'ta-IN';

export type VaaniRole = 'farmer' | 'retail' | 'wholesaler';

export type TrustBadge =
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

export interface MandiRecord {
  id: string;
  crop: string;
  aliases: string[];
  market: string;
  state: string;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  unit: string;
  updatedAt: string;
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
