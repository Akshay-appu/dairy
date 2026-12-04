import type { SplitDraftAction } from '../utils/voiceSplitter';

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
  | 'gemini_ai'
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
  | 'auction_copilot'
  | 'spoilage_shield'
  | 'khata_witness'
  | 'tempo_pool'
  | 'farm_log'
  | 'negotiation_bridge'
  | 'crate_custody'
  | 'safe_harvest'
  | 'grade_split'
  | 'credit_passport'
  | 'glut_radar'
  | 'ambiguous'
  | 'out_of_scope';

export type PattiAuditStatus = 'fair' | 'caution' | 'high_alert';

export interface PattiAuditInfo {
  status: PattiAuditStatus;
  title: string;
  detail: string;
  commissionPct: number;
  totalDeductionPct: number;
}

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
  localizedName?: Record<VaaniLang, string>;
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
  localizedCrop?: Record<VaaniLang, string>;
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

export interface SuggestedKhataEntry {
  customerName: string;
  amount: number;
  itemNote: string;
  date: string;
  customerPhone?: string | null;
  witnessSlipText: string;
}

export interface SuggestedFarmLogBundle {
  rawTranscript: string;
  actions: SplitDraftAction[];
  summaryLines: string[];
  diaryCount: number;
  financeCount: number;
  totalFinanceAmount: number;
}

export interface SuggestedCrateEntry {
  partyName: string;
  containerType: 'crate' | 'gunny_bag' | 'tray';
  cropNote: string;
  qtyOut: number;
  qtyReturned: number;
  netPendingDelta: number;
  depositPerUnit: number;
  depositAtRisk: number;
  reminderSlipText: string;
}

export interface SuggestedSafeHarvestCard {
  status: 'warning' | 'safe';
  cropName: string;
  plotName: string | null;
  chemicalName: string | null;
  sprayDate: string | null;
  phiDays: number | null;
  safeHarvestDate: string | null;
  remainingDays: number;
  title: string;
  detail: string;
  buyerPassportTexts: Record<VaaniLang, string>;
}

export interface SuggestedGradeSplitCard {
  cropId: string;
  cropName: string;
  totalCrates: number;
  gradeACrates: number;
  gradeBCrates: number;
  gradeCCrates: number;
  tripHours: number;
  tempC: number;
  humidity: number;
  shrinkagePct: number;
  mixedTotal: number;
  sortedGrossTotal: number;
  sortingLabourCost: number;
  sortedNetTotal: number;
  extraProfit: number;
  recommendSort: boolean;
  gradeLotSlipText: string;
}

export interface SuggestedCreditPassportCard {
  periodStart: string;
  periodEnd: string;
  farmerName: string;
  locationLabel: string;
  totalTurnover: number;
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  netMarginPct: number;
  activeMonths: number;
  billsCount: number;
  gallaTurnover: number;
  repeatBuyersCount: number;
  diaryActivitiesCount: number;
  pendingCratesCount: number;
  pendingCratesValue: number;
  isSparse: boolean;
}

export interface SuggestedGlutCard {
  mode: 'log_intent' | 'check_risk' | 'import_code';
  cropId: string;
  cropName: string;
  targetDate: string;
  targetMarketId: string;
  targetMarketName: string;
  cratesQty: number;
  villageArea: string;
  source: 'self' | 'village_code';
  riskLevel: 'low' | 'moderate' | 'high';
  totalLoggedCrates: number;
  selfCrates: number;
  peerCrates: number;
  entriesCount: number;
  shareCode: string;
  whatsappShareText: string;
  alternativeMarketHint: string;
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
  replyLang?: VaaniLang;
  sources: SourceCitation[];
  trustBadge: TrustBadge;
  suggestedReminder?: SuggestedReminder;
  suggestedFinanceEntry?: SuggestedFinanceEntry;
  suggestedKhataEntry?: SuggestedKhataEntry;
  suggestedFarmLog?: SuggestedFarmLogBundle;
  suggestedCrateEntry?: SuggestedCrateEntry;
  suggestedSafeHarvest?: SuggestedSafeHarvestCard;
  suggestedGradeSplit?: SuggestedGradeSplitCard;
  suggestedCreditPassport?: SuggestedCreditPassportCard;
  suggestedGlutCard?: SuggestedGlutCard;
  openNegotiationBridge?: { buyerLang?: VaaniLang | null };
  auditStatus?: PattiAuditStatus;
  pattiAudit?: PattiAuditInfo;
  shareText?: string;
  shareLabel?: string;
  expectsFollowUp?: boolean;
  disambiguationOptions?: string[];
  isFallback?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  spokenText?: string;
  replyLang?: VaaniLang;
  /** Original user query that triggered this assistant message so switching languages re-localizes instantly */
  sourceQuery?: string;
  timestamp: string;
  trustBadge?: TrustBadge;
  sources?: SourceCitation[];
  suggestedReminder?: SuggestedReminder;
  suggestedFinanceEntry?: SuggestedFinanceEntry;
  suggestedKhataEntry?: SuggestedKhataEntry;
  suggestedFarmLog?: SuggestedFarmLogBundle;
  suggestedCrateEntry?: SuggestedCrateEntry;
  suggestedSafeHarvest?: SuggestedSafeHarvestCard;
  suggestedGradeSplit?: SuggestedGradeSplitCard;
  suggestedCreditPassport?: SuggestedCreditPassportCard;
  suggestedGlutCard?: SuggestedGlutCard;
  auditStatus?: PattiAuditStatus;
  pattiAudit?: PattiAuditInfo;
  shareText?: string;
  shareLabel?: string;
  expectsFollowUp?: boolean;
  disambiguationOptions?: string[];
  isFallback?: boolean;
}

/** Maps VaaniLang (including Kanglish `kn-en`) to a valid BCP-47 speech locale for STT/TTS. */
export function toSpeechLocale(lang: VaaniLang): string {
  if (lang === 'kn-en') return 'en-IN';
  return lang;
}
