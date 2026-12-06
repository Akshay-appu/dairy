import type { SplitDraftAction } from '../utils/voiceSplitter';

export type VaaniLang =
  | 'en-IN'
  | 'kn-IN'
  | 'kn-en'
  | 'te-IN'
  | 'ta-IN'
  | 'ml-IN'
  | 'hi-IN';

export type VaaniRole = 'farmer' | 'retail' | 'wholesaler' | 'market' | 'customer';

export type TrustBadge =
  | 'ready'
  | 'live_api'
  | 'local_ledger'
  | 'govt_source'
  | 'calculator'
  | 'sample_rate'
  | 'agmarknet_live'
  | 'mandi_reference'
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
  | 'dairy_shield'
  | 'vet_finder'
  | 'irrigation'
  | 'customer_hub'
  | 'wholesale_orders'
  | 'daily_pulse'
  | 'smart_alarm'
  | 'farm_diary_pro'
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

export interface LiveAgmarknetMarketQuote {
  market: string;
  district: string;
  state: string;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  arrivalDate: string;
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
  district?: string;
  state: string;
  arrivalDate?: string;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  sourceType?: 'agmarknet_live' | 'mandi_reference';
  /** Per-APMC quotes across South Indian markets */
  quotes: MandiMarketQuote[];
  /** Optional live Agmarknet nationwide quotes */
  liveMarkets?: LiveAgmarknetMarketQuote[];
}

export type MandiPriceRecord = MandiRecord;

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

export interface SuggestedMilkPour {
  pourDate: string;
  shift: 'morning' | 'evening';
  animalType: 'cow' | 'buffalo';
  litres: number;
  fat: number;
  snf: number;
  clr: number;
  ratePerLitre: number;
  totalAmount: number;
  diagnosisHeadline: string;
  diagnosisSeverity: 'good' | 'caution' | 'alert';
  activeWithdrawalWarning?: string;
  notes: string;
}

export interface SuggestedCowAlert {
  action: 'withdrawal' | 'ai_heat';
  cowName: string;
  species: 'cow' | 'buffalo';
  eventDate: string;
  withdrawalDays?: number;
  withdrawalUntilDate?: string;
  medicineName?: string;
  repeatHeatDate?: string;
  pregnancyCheckDate?: string;
  dryOffDate?: string;
  calvingDate?: string;
  summaryText: string;
}

export type DairyShieldTab = 'today' | 'monthly' | 'cows' | 'doctor' | 'care' | 'forecast';

export interface SuggestedCowWeight {
  cowName: string;
  animalType: 'cow' | 'buffalo';
  girthIn: number;
  lengthIn: number;
  estimatedKg: number;
  dailyDmMinKg: number;
  dailyDmMaxKg: number;
  dailyDmKg: number;
  heiferAiReady: boolean;
  measuredDate: string;
  summaryText: string;
}

export interface SuggestedVetPlace {
  id: string;
  name: string;
  phone: string | null;
  address: string;
  lat: number;
  lon: number;
  type: 'vet_hospital' | 'vet_pharmacy';
  distanceKm: number;
  telUrl: string | null;
  directionsUrl: string;
}

export interface SuggestedVetEmergencyCard {
  locationLabel: string;
  places: SuggestedVetPlace[];
  helplineNumber: string;
  helplineTelUrl: string;
  mapsSearchUrl: string;
  whatsappBriefText: string;
  isOfflineFallback: boolean;
  isCached: boolean;
}

export interface DailyThiForecastItem {
  dateYmd: string;
  dayOffset: number;
  tempMaxC: number;
  humidityMaxPct: number;
  peakThi: number;
  severity: 'comfort' | 'caution' | 'alert' | 'severe';
}

export interface SuggestedIrrigationCard {
  mode: 'soil_irrigation' | 'thi_forecast';
  locationLabel: string;
  verdict: 'irrigate_today' | 'light_drip' | 'skip_irrigation';
  verdictLabel: string;
  explanation: string;
  topsoilMoisture: number;
  rootZoneMoisture: number;
  soilTempC: number;
  et0MmDay: number;
  rainNext48hMm: number;
  thiForecast7d: DailyThiForecastItem[];
  nextHighThiDay: DailyThiForecastItem | null;
  isOfflineCache: boolean;
}

export type CustomerHubTabId =
  | 'fair_price'
  | 'pure_plate'
  | 'smart_basket'
  | 'kitchen_guard'
  | 'bulk_split';

export interface SuggestedCustomerHubCard {
  tab: CustomerHubTabId;
  title: string;
  badgeLabel: string;
  severity: 'good' | 'caution' | 'alert' | 'info';
  summary: string;
  whatsappText?: string;
}

export type WholesaleHubTabId = 'suppliers' | 'pos' | 'inbox';

export interface SuggestedTradeRelayCard {
  tab: WholesaleHubTabId;
  title: string;
  badgeLabel: string;
  summary: string;
  whatsappText?: string;
  prefillPoText?: string;
  openFarmerBroadcast?: boolean;
}

export interface SuggestedSmartAlarm {
  roleScope: 'farmer' | 'retailer' | 'wholesaler' | 'marketer' | 'customer' | 'all';
  category:
    | 'galla_close'
    | 'khata_followup'
    | 'po_gatecheck'
    | 'order_dispatch'
    | 'restock'
    | 'spoilage_clearance'
    | 'milk_pour'
    | 'cow_care'
    | 'phi_harvest'
    | 'mandi_auction'
    | 'crate_return'
    | 'kitchen_cook'
    | 'milkman_log'
    | 'custom';
  title: string;
  voiceMessage: string;
  triggerTimeHhmm: string;
  triggerDate?: string | null;
  repeatDaily: boolean;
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
  suggestedMilkPour?: SuggestedMilkPour;
  suggestedCowAlert?: SuggestedCowAlert;
  suggestedCowWeight?: SuggestedCowWeight;
  suggestedVetCard?: SuggestedVetEmergencyCard;
  suggestedIrrigationCard?: SuggestedIrrigationCard;
  suggestedCustomerHub?: SuggestedCustomerHubCard;
  suggestedTradeRelay?: SuggestedTradeRelayCard;
  suggestedSmartAlarm?: SuggestedSmartAlarm;
  openNegotiationBridge?: { buyerLang?: VaaniLang | null };
  openDairyShield?: boolean;
  openDairyShieldTab?: DairyShieldTab;
  openCustomerHubTab?: CustomerHubTabId;
  openWholesaleHubTab?: WholesaleHubTabId;
  openSmartAlarms?: boolean;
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
  suggestedMilkPour?: SuggestedMilkPour;
  suggestedCowAlert?: SuggestedCowAlert;
  suggestedCowWeight?: SuggestedCowWeight;
  suggestedVetCard?: SuggestedVetEmergencyCard;
  suggestedIrrigationCard?: SuggestedIrrigationCard;
  suggestedCustomerHub?: SuggestedCustomerHubCard;
  suggestedTradeRelay?: SuggestedTradeRelayCard;
  suggestedSmartAlarm?: SuggestedSmartAlarm;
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
