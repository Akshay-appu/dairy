import { hasSmartAlarmSignal } from '../services/smartAlarmsService';
import { hasVetFinderSignal } from '../services/vetFinderService';
import { hasAuctionCopilotSignal } from './auctionCopilot';
import { hasCrateCustodySignal } from './crateCustodyEngine';
import { hasCreditPassportSignal } from './creditPassportEngine';
import { hasCustomerHubSignal } from './customerHubEngine';
import { hasDailyPulseSignal } from './dailyActivityAggregator';
import { hasDairyShieldSignal } from './dairyShieldEngine';
import { hasFarmDiaryProSignal } from './farmDiaryProEngine';
import { hasGlutRadarSignal } from './glutRadarEngine';
import { hasGradeSplitSignal } from './gradeSplitSimulator';
import { hasKhataWitnessSignal } from './khataWitness';
import { detectLedgerQueryType } from './localLedgerService';
import { lookupMandiPrice } from './mandiService';
import { hasMuddyHandsFarmLogSignal } from './muddyHandsBridge';
import { hasNegotiationBridgeSignal } from './negotiationBridge';
import { hasPattiIntentSignal } from './pattiCalculator';
import { parseQuickFinanceEntry } from './quickEntryParser';
import { hasRateBoardSignal } from './rateBoardParser';
import { hasSafeHarvestCheckSignal } from './safeHarvestGuard';
import { normalizeSpeechQuery } from './speechNormalizer';
import { hasSpoilageShieldSignal } from './spoilageShield';
import { hasTempoPoolSignal } from './tempoPoolCalculator';
import { hasWholesaleOrdersSignal } from './tradeRelayEngine';
import { VaaniIntent } from './types';
import { hasIrrigationSignal, hasThiForecastSignal } from './weatherService';

const WEATHER_KEYS = [
  'weather', 'rain', 'temperature', 'forecast', 'climate', 'wind', 'heat', 'spoilage', 'freshness', 'humidity',
  'havamana', 'male', 'ಹವಾಮಾನ', 'ಮಳೆ', 'ಬಿಸಿಲು',
  'వాతావరణం', 'వర్షం', 'ఎండ',
  'mausam', 'barish', 'मौसम', 'बारिश', 'गर्मी',
  'vanilai', 'mazhai', 'வானிலை', 'மழை', 'வெப்பம்',
  'കാലാവസ്ഥ', 'മഴ', 'ചൂട്',
];

const NEARBY_MARKET_KEYS = [
  'nearby market', 'nearby markets', 'nearby apmc', 'mandi near', 'market near', 'apmc near',
  'compare 3 nearby', 'compare nearby',
  'today’s market prices', "today's market prices", 'market prices', 'veg & fruit rates', 'veg and fruit',
  'ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆ', 'ಹತ್ತಿರದ apmc', 'ಹತ್ತಿರದ ಮಂಡಿ', 'ಸಮೀಪದ ಮಾರುಕಟ್ಟೆ', 'hattirada market', 'hattirada mandi',
  'సమీప మార్కెట్', 'సమీప apmc', 'సమీప మండీ', 'அருகிலுள்ள சந்தை', 'அருகிலுள்ள apmc', 'அருகிலுள்ள மண்டி',
  'സമീപ മാർക്കറ്റ്', 'സമീപ apmc', 'नजदीकी मंडी', 'नजदीकी बाजार', 'के पास मंडी',
];

const MANDI_KEYS = [
  'price', 'rate', 'rates', 'mandi', 'market', 'apmc', 'bele', 'bhav', 'vilai',
  'ದರ', 'ಬೆಲೆ', 'ಮಾರುಕಟ್ಟೆ', 'ಮಂಡಿ',
  'ధర', 'మార్కెట్', 'మండీ',
  'भाव', 'मंडी', 'दाम',
  'விலை', 'சந்தை',
  'വില', 'നിരക്ക്', 'മാർക്കറ്റ്',
];

const REMINDER_KEYS = [
  'remind', 'reminder', 'alert', 'schedule', 'alarm',
  'ಜ್ಞಾಪನೆ', 'ನೆನಪಿಸು',
  'రిమైండర్', 'గుర్తుచేయి',
  'रिमाइंडर', 'याद',
  'நினைவூட்டல்',
  'ഓർമ്മപ്പെടുത്തൽ',
];

const SCHEME_KEYS = [
  'scheme', 'yojana', 'subsidy', 'kisan', 'pm-kisan', 'pmkisan', 'pmfby',
  'bima', 'insurance', 'loan', 'kcc', 'krishi bhagya',
  'ಯೋಜನೆ', 'ಸಬ್ಸಿಡಿ', 'ವಿಮೆ', 'ಸಾಲ', 'ಪಿಎಂ-ಕಿಸಾನ್', 'ಪಿಎಂ ಕಿಸಾನ್',
  'పథకం', 'రాయితీ', 'బీమా', 'రుణం', 'పిఎం కిసాన్',
  'योजना', 'सब्सिडी', 'बीमा', 'पीएम-किसान', 'पीएम किसान',
  'திட்டம்', 'மானியம்', 'காப்பீடு', 'பிஎம்-கிசான்', 'பிஎம் கிசான்',
  'പദ്ധതി', 'സബ്സിഡി', 'ഇൻഷുറൻസ്', 'വായ്പ', 'പിഎം കിസാൻ',
];

const GUIDE_KEYS = [
  'spray', 'spraying', 'sowing', 'seed', 'blight', 'pest', 'disease', 'fertilizer', 'crop', 'guide',
  'ಸಿಂಪಡಣೆ', 'ಬಿತ್ತನೆ', 'ರೋಗ', 'ಕೀಟ', 'ಮಾರ್ಗದರ್ಶನ',
  'పిచికారీ', 'విత్తనం', 'తెగులు', 'రోగం',
  'छिड़काव', 'बुवाई', 'रोग', 'मार्गदर्शन',
  'தெளிப்பு', 'விதைப்பு', 'நோய்', 'வழிகாட்டுதல்',
  'സ്പ്രേ', 'വിത്ത്', 'രോഗം', 'കീടം',
];

function hasAny(q: string, keys: string[]): boolean {
  return keys.some((k) => q.includes(k));
}

export function detectIntent(query: string): VaaniIntent {
  const raw = query.trim();
  const normalized = normalizeSpeechQuery(raw);
  if (!normalized) return 'out_of_scope';

  const combined = `${normalized} ${raw.toLowerCase()}`;

  // 0. Live Border-Mandi Negotiation Bridge ("open trade bridge", "negotiate in tamil")
  if (hasNegotiationBridgeSignal(normalized, raw)) {
    return 'negotiation_bridge';
  }

  // 0b. Voice-Locked Safe-Harvest PHI Check ("can I harvest plot 2", "safe harvest status")
  if (hasSafeHarvestCheckSignal(normalized, raw)) {
    return 'safe_harvest';
  }

  // 0c. Ghost Crate & Bardana Custody Tracker ("sent 20 crates to Ravi", "pending crates")
  if (hasCrateCustodySignal(normalized, raw)) {
    return 'crate_custody';
  }

  // 0d. Phase 2: Village Glut Radar (Harvest Intent / Village Code / Tomorrow Glut Check)
  if (hasGlutRadarSignal(normalized, raw)) {
    return 'glut_radar';
  }

  // 0e. Phase 2: Sort vs. Mixed Grade-Split & Heat-Shrinkage Profit Simulator
  if (hasGradeSplitSignal(normalized, raw)) {
    return 'grade_split';
  }

  // 0f. Phase 2: Voice-Built Bank & KCC 6-Month Credit Passport
  if (hasCreditPassportSignal(normalized, raw)) {
    return 'credit_passport';
  }

  // 0g-pre1. Emergency Nearby Vet & 1962 Helpline (must run before dairy_shield so "call cow doctor" routes here)
  if (hasVetFinderSignal(normalized, raw)) {
    return 'vet_finder';
  }

  // 0g-pre2. Zero-Sensor Smart Irrigation, Soil Moisture & 7-Day Dairy THI Forecast
  if (hasIrrigationSignal(normalized, raw) || hasThiForecastSignal(normalized, raw)) {
    return 'irrigation';
  }

  // 0g-pre1. Farm Diary Pro (Break-Even Meter, Tank-Mix Guard, Spray Window, Coolie/Tractor Muster, Borewell Pump)
  if (hasFarmDiaryProSignal(raw)) {
    return 'farm_diary_pro';
  }

  // 0g-pre2a. Smart Role Alarms & Voice Reminders (confirm-first)
  if (hasSmartAlarmSignal(normalized, raw)) {
    return 'smart_alarm';
  }

  // 0g-pre2a2. Live Daily Activity Pulse & Spoken Briefing (direct SQLite figures before Gemini fallback)
  if (hasDailyPulseSignal(normalized, raw)) {
    return 'daily_pulse';
  }

  // 0g-pre2b. Wholesaler Supplier Book, Voice POs, 5 AM Gate-Check & 4-Role Order Relay
  if (hasWholesaleOrdersSignal(normalized, raw)) {
    return 'wholesale_orders';
  }

  // 0g-pre3. Customer Hub (Fair-Price Radar, FSSAI DART Pure-Plate, Stall Bill & Change, Kitchen Guard, Bulk Split)
  if (hasCustomerHubSignal(normalized, raw)) {
    return 'customer_hub';
  }

  // 0g. Dairy Shield (Milk Pour Passbook, FAT/SNF Slip-Doctor, AMCS Check, Cow Radar & Withdrawal Guard)
  if (hasDairyShieldSignal(normalized, raw)) {
    return 'dairy_shield';
  }

  // 1. Voice Khata Witness (counter credit entry with customer + amount)
  if (hasKhataWitnessSignal(normalized, raw)) {
    return 'khata_witness';
  }

  // 2. Village Split-Load Tempo Pool Calculator
  if (hasTempoPoolSignal(normalized, raw)) {
    return 'tempo_pool';
  }

  // 3. Dynamic 3-Window Spoilage Pricing Shield (must run before quick_entry/weather)
  if (hasSpoilageShieldSignal(normalized, raw)) {
    return 'spoilage_shield';
  }

  // 4. Live Auction Ear Break-Even Co-Pilot (must run before mandi/patti)
  if (hasAuctionCopilotSignal(normalized, raw)) {
    return 'auction_copilot';
  }

  // 5. Voice Daily Rate Board (e.g. "rate board tomato 30 onion 40 banana 55")
  if (hasRateBoardSignal(normalized, raw)) {
    return 'rate_board';
  }

  // 6. Deterministic Talking Patti Audit Calculator
  if (hasPattiIntentSignal(normalized, raw)) {
    return 'patti_calc';
  }

  // 7. Unified Muddy-Hands Multi-Activity Farm Diary & Finance Log
  if (hasMuddyHandsFarmLogSignal(normalized, raw)) {
    return 'farm_log';
  }

  // 8. Voice-to-Finance draft entry
  if (parseQuickFinanceEntry(raw, normalized) !== null) {
    return 'quick_entry';
  }

  // 8. Personal / Shop SQLite ledger queries
  if (detectLedgerQueryType(normalized, raw) !== null) {
    return 'ledger';
  }

  // 9. General nearby markets / compare 3 nearby APMCs
  if (hasAny(combined, NEARBY_MARKET_KEYS) && lookupMandiPrice(combined) === null) {
    return 'nearby_markets';
  }

  // 10. Core farm & market intents
  if (hasAny(combined, REMINDER_KEYS) && !hasAny(combined, ['heat', 'freshness', 'spoilage'])) {
    return 'reminder';
  }
  if (hasAny(combined, WEATHER_KEYS)) return 'weather';
  if (hasAny(combined, MANDI_KEYS)) return 'mandi';
  if (hasAny(combined, SCHEME_KEYS)) return 'scheme';
  if (hasAny(combined, GUIDE_KEYS)) return 'guide';

  // 11. Ambiguity detection: bare crop name without explicit price/disease/patti keyword
  if (lookupMandiPrice(normalized) !== null || lookupMandiPrice(raw) !== null) {
    return 'ambiguous';
  }

  return 'out_of_scope';
}
