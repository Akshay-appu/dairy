import { formatINR } from '../utils/format';
import { VaaniLang } from './types';

export type PendingSlotType =
  | 'finance_type'
  | 'patti_rate'
  | 'auction_qty'
  | 'khata_confirm'
  | 'finance_confirm'
  | 'reminder_confirm'
  | 'tempo_fare';

export interface PartialSlotFields {
  amount?: number;
  rawNotes?: string;
  quantity?: number;
  unit?: string;
  commissionPct?: number;
  chargesAmount?: number;
  bidRate?: number;
  cropName?: string;
  tempoMembersRaw?: string;
}

export interface ConversationState {
  pendingSlot: PendingSlotType | null;
  partialFields: PartialSlotFields;
  turnsRemaining: number;
}

export type VoiceActionCommand = 'confirm' | 'cancel' | 'share' | null;

const conversationState: ConversationState = {
  pendingSlot: null,
  partialFields: {},
  turnsRemaining: 0,
};

export function getConversationState(): Readonly<ConversationState> {
  return {
    pendingSlot: conversationState.pendingSlot,
    partialFields: { ...conversationState.partialFields },
    turnsRemaining: conversationState.turnsRemaining,
  };
}

export function setPendingSlot(
  slot: PendingSlotType,
  fields: PartialSlotFields = {},
  maxTurns: number = 2
): void {
  conversationState.pendingSlot = slot;
  conversationState.partialFields = { ...fields };
  conversationState.turnsRemaining = maxTurns;
}

export function clearPendingSlot(): void {
  conversationState.pendingSlot = null;
  conversationState.partialFields = {};
  conversationState.turnsRemaining = 0;
}

export function resetConversationState(): void {
  clearPendingSlot();
}

// --- Localized Voice Confirm / Cancel / Share Detector ---

const AFFIRMATIVE_RE =
  /^(?:yes|yeah|yep|yup|confirm|save|save it|ok|okay|sure|done|proceed|do it|alright|haan|han|ha|haudu|howdu|sari|save maadi|ಹೌದು|ಸೇವ್|ಸರಿ|ಉಳಿಸಿ|ಅవును|అవును|సేవ్|ஆம்|சேமி|சரி|അതെ|സേവ്|ശരി|हाँ|हा|सेव|ठीक है|जी हाँ)\b/i;

const NEGATIVE_RE =
  /^(?:no|nope|nah|cancel|stop|skip|dont|don't|never mind|leave it|beda|bēda|illa|nahi|nahin|ಬೇಡ|ರದ್ದು|ನಿಲ್ಲಿಸಿ|వద్దు|రద్దు|வேண்டாம்|ரத்து|വേണ്ട|റദ്ദാക്കുക|नहीं|मत करो|कैंसल|रद्द)\b/i;

const SHARE_RE =
  /(?:^|\b)(?:share|whatsapp|send on whatsapp|send slip|share slip|patti share|ಕಳುಹಿಸು|ಹಂಚು|ಪಟ್ಟಿ ಶೇರ್|షేర్|పంపు|பகிர்|அனுப்பு|ഷെയർ|അയയ്ക്കുക|शेयर|भेजो|व्हाट्सएप)/i;

/**
 * Detects short voice action commands ("Yes / Confirm / Save", "No / Cancel / Stop",
 * or "Share / WhatsApp") across all 7 languages. Only triggers on concise utterances
 * (<= 6 words) so normal multi-word questions are never hijacked.
 */
export function detectVoiceActionCommand(rawQuery: string): VoiceActionCommand {
  const clean = rawQuery.trim().replace(/[.?!।,]+$/g, '').trim();
  if (!clean) return null;
  const wordCount = clean.split(/\s+/).length;
  if (wordCount > 6) return null;

  if (NEGATIVE_RE.test(clean)) return 'cancel';
  if (SHARE_RE.test(clean)) return 'share';
  if (AFFIRMATIVE_RE.test(clean)) return 'confirm';
  return null;
}

// --- Localized Clarifying Prompts ---

export function buildClarifyingPrompt(
  slot: PendingSlotType,
  fields: PartialSlotFields,
  lang: VaaniLang
): string {
  if (slot === 'finance_type') {
    const amt = formatINR(fields.amount ?? 0);
    switch (lang) {
      case 'kn-IN':
        return `${amt} ಖರ್ಚೇ ಅಥವಾ ಮಾರಾಟ / ಆದಾಯವೇ? "ಖರ್ಚು" ಅಥವಾ "ಮಾರಾಟ" ಎಂದು ಹೇಳಿ.`;
      case 'kn-en':
        return `${amt} kharchu na athava maarata (sale) na? "Expense" athava "Sale" endu heli.`;
      case 'te-IN':
        return `${amt} ఖర్చా లేక అమ్మకం / ఆదాయమా? "ఖర్చు" లేదా "అమ్మకం" అని చెప్పండి.`;
      case 'ta-IN':
        return `${amt} செலவா அல்லது விற்பனை / வருமானமா? "செலவு" அல்லது "விற்பனை" என்று சொல்லுங்கள்.`;
      case 'ml-IN':
        return `${amt} ചെലവാണോ അതോ വിൽപ്പന / വരുമാനമാണോ? "ചെലവ്" അല്ലെങ്കിൽ "വിൽപ്പന" എന്ന് പറയൂ.`;
      case 'hi-IN':
        return `क्या ${amt} खर्च था या बिक्री / आय? कृपया "खर्च" या "बिक्री" बोलें।`;
      default:
        return `Was ${amt} an expense or a sale? Say "expense" or "sale".`;
    }
  }

  if (slot === 'patti_rate') {
    const unit = fields.unit || 'crate';
    const qty = fields.quantity ?? 0;
    switch (lang) {
      case 'kn-IN':
        return `${qty} ${unit} ಮಂಡಿ ಪಟ್ಟಿಗೆ ಪ್ರತಿ ${unit} ದರ ಎಷ್ಟು ರೂಪಾಯಿ?`;
      case 'kn-en':
        return `${qty} ${unit} Mandi Patti ge prathi ${unit} rate eshtu rupees?`;
      case 'te-IN':
        return `${qty} ${unit} మండీ పట్టీ కోసం ఒక్కో ${unit} ధర ఎంత రూపాయలు?`;
      case 'ta-IN':
        return `${qty} ${unit} மண்டி பட்டிக்கு ஒரு ${unit} விலை எத்தனை ரூபாய்?`;
      case 'ml-IN':
        return `${qty} ${unit} മണ്ടി പട്ടിക്ക് ഒരു ${unit} നിരക്ക് എത്ര രൂപയാണ്?`;
      case 'hi-IN':
        return `${qty} ${unit} मंडी पट्टी के लिए प्रति ${unit} भाव कितने रुपये है?`;
      default:
        return `What is the rate per ${unit} in rupees for ${qty} ${unit}s?`;
    }
  }

  if (slot === 'auction_qty') {
    const crop = fields.cropName || 'produce';
    const rate = formatINR(fields.bidRate ?? 0);
    switch (lang) {
      case 'kn-IN':
        return `${crop} ಹರಾಜು ಬಿಡ್ ${rate} — ಈ ಲಾಟ್‌ನಲ್ಲಿ ಎಷ್ಟು ಕ್ರೇಟ್ ಅಥವಾ ಕ್ವಿಂಟಾಲ್ ಇವೆ?`;
      case 'kn-en':
        return `${crop} auction bid ${rate} — ee lot nalli eshtu crates athava quintals ide?`;
      case 'te-IN':
        return `${crop} వేలం బిడ్ ${rate} — ఈ లాట్‌లో ఎన్ని క్రేట్లు లేదా క్వింటాళ్లు ఉన్నాయి?`;
      case 'ta-IN':
        return `${crop} ஏல விலை ${rate} — இந்த லாட்டில் எத்தனை கிரேட் அல்லது குவிண்டால் உள்ளன?`;
      case 'ml-IN':
        return `${crop} ലേല നിരക്ക് ${rate} — ഈ ലോട്ടിൽ എത്ര ക്രേറ്റ് അല്ലെങ്കിൽ ക്വിന്റൽ ഉണ്ട്?`;
      case 'hi-IN':
        return `${crop} की बोली ${rate} है — इस लॉट में कितने क्रेट या क्विंटल हैं?`;
      default:
        return `Auction bid is ${rate} for ${crop} — how many crates or quintals are in this lot?`;
    }
  }

  if (slot === 'tempo_fare') {
    switch (lang) {
      case 'kn-IN':
        return 'ಒಟ್ಟು ಟೆಂಪೋ ಬಾಡಿಗೆ ಎಷ್ಟು ರೂಪಾಯಿ? (ಉದಾ: 1500)';
      case 'kn-en':
        return 'Ottu tempo baadige (fare) eshtu rupees? (Example: 1500)';
      case 'te-IN':
        return 'మొత్తం టెంపో బాడుగ ఎంత రూపాయలు? (ఉదా: 1500)';
      case 'ta-IN':
        return 'மொத்த டெம்போ வாடகை எத்தனை ரூபாய்? (எ.கா: 1500)';
      case 'ml-IN':
        return 'ആകെ ടെമ്പോ വാടക എത്ര രൂപയാണ്? (ഉദാ: 1500)';
      case 'hi-IN':
        return 'कुल टेम्पो भाड़ा कितने रुपये है? (उदाहरण: 1500)';
      default:
        return 'What is the total tempo fare in rupees? (For example, 1500)';
    }
  }

  return '';
}

export function buildCancelConfirmation(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN':
      return 'ಸರಿ, ರದ್ದುಮಾಡಲಾಗಿದೆ. ಬೇರೆ ಏನು ಸಹಾಯ ಬೇಕು?';
    case 'kn-en':
      return 'Sari, cancel maadide. Bere enu sahaya beku?';
    case 'te-IN':
      return 'సరే, రద్దు చేయబడింది. ఇంకేమైనా సహాయం కావాలా?';
    case 'ta-IN':
      return 'சரி, ரத்து செய்யப்பட்டது. வேறு என்ன உதவி வேண்டும்?';
    case 'ml-IN':
      return 'ശരി, റദ്ദാക്കി. മറ്റെന്തെങ്കിലും സഹായം വേണോ?';
    case 'hi-IN':
      return 'ठीक है, रद्द कर दिया गया है। और क्या मदद करूँ?';
    default:
      return 'Okay, cancelled. What else can I help you with?';
  }
}

// --- Slot Detection for Incomplete Queries ---

const SAVE_ONLY_FINANCE_RE =
  /\b(?:save|add|log|record|entry|note)\b|ಉಳಿಸಿ|ದಾಖಲಿಸಿ|సేవ్|சேமி|സേവ്|सेव|दर्ज/i;

const EXPLICIT_EXPENSE_RE =
  /\b(spent|paid|bought|expense|cost|purchase|kharchu|kharch)\b|ಖರ್ಚು|ఖర్చు|செலவு|ചെലവ്|खर्च/i;

const EXPLICIT_SALE_RE =
  /\b(sold|earned|received|income|sale|maarata|bikri)\b|ಮಾರಾಟ|ಆದಾಯ|అమ్మకం|ఆదాయం|விற்பனை|வருமானம்|വിൽപ്പന|വരുമാനം|बिक्री|आय/i;

/**
 * Checks whether the user uttered an incomplete multi-turn request that
 * needs a single quick clarifying question (finance type, patti rate,
 * auction quantity, or tempo fare).
 */
export function detectIncompleteSlotPrompt(
  rawQuery: string,
  normalized: string,
  lang: VaaniLang
): { slot: PendingSlotType; prompt: string } | null {
  const combined = `${normalized} ${rawQuery.toLowerCase()}`.trim();

  // 1. Incomplete finance log: "save 800 rupees" without expense or sale
  if (
    SAVE_ONLY_FINANCE_RE.test(combined) &&
    !EXPLICIT_EXPENSE_RE.test(combined) &&
    !EXPLICIT_SALE_RE.test(combined) &&
    !/\b(khata|udhaar|credit|udri|tempo|patti|auction|bid)\b|ಖಾತಾ|ಉದ್ರಿ|खाता|उधार/i.test(combined)
  ) {
    const amtMatch = /(?:₹|rs\.?\s*)?(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:rs\.?|rupees?|₹|ರೂ|ರೂಪಾಯಿ|रुपये|ரூபாய்|రూపాయలు|രൂപ)?/i.exec(
      rawQuery
    );
    if (amtMatch) {
      const amount = Number(amtMatch[1].replace(/,/g, ''));
      if (Number.isFinite(amount) && amount > 0 && amount <= 10_000_000) {
        const fields: PartialSlotFields = { amount, rawNotes: rawQuery.trim() };
        setPendingSlot('finance_type', fields, 2);
        return {
          slot: 'finance_type',
          prompt: buildClarifyingPrompt('finance_type', fields, lang),
        };
      }
    }
  }

  return null;
}

export interface SlotResolutionResult {
  handled: boolean;
  cancelled?: boolean;
  rewrittenQuery?: string;
}

/**
 * Attempts to resolve an active pending slot using the user's follow-up turn.
 * Auto-clears after 2 unrelated turns or on explicit cancel.
 */
export function tryResolvePendingSlot(
  rawQuery: string,
  normalized: string
): SlotResolutionResult {
  const slot = conversationState.pendingSlot;
  if (!slot) return { handled: false };

  // Confirmation slots (khata/finance/reminder) are handled directly by the screen action handler;
  // if the user moved on to a fresh query, clear them cleanly.
  if (slot === 'khata_confirm' || slot === 'finance_confirm' || slot === 'reminder_confirm') {
    clearPendingSlot();
    return { handled: false };
  }

  const cmd = detectVoiceActionCommand(rawQuery);
  if (cmd === 'cancel') {
    clearPendingSlot();
    return { handled: true, cancelled: true };
  }

  const combined = `${normalized} ${rawQuery.toLowerCase()}`.trim();
  const f = conversationState.partialFields;

  // 1. Resolve finance_type ("expense" vs "sale")
  if (slot === 'finance_type' && f.amount) {
    const isExpense = EXPLICIT_EXPENSE_RE.test(combined);
    const isSale = EXPLICIT_SALE_RE.test(combined);
    if (isExpense || isSale) {
      const verb = isSale && !isExpense ? 'sold' : 'spent';
      const noteTail = f.rawNotes ? ` (${f.rawNotes})` : '';
      clearPendingSlot();
      return {
        handled: true,
        rewrittenQuery: `${verb} ${f.amount} rupees${noteTail}`,
      };
    }
  }

  // 2. Resolve patti_rate (user replies with a number, e.g., "450" or "450 rupees 5% comm")
  if (slot === 'patti_rate' && f.quantity) {
    const rateMatch = /(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)/i.exec(rawQuery.replace(/,/g, ''));
    if (rateMatch) {
      const rate = Number(rateMatch[1]);
      if (Number.isFinite(rate) && rate > 0) {
        const commPart =
          f.commissionPct && f.commissionPct > 0
            ? `, ${f.commissionPct}% comm`
            : /%/.test(rawQuery)
              ? `, ${rawQuery.replace(rateMatch[0], '').trim()}`
              : '';
        const chargePart =
          f.chargesAmount && f.chargesAmount > 0 ? `, ${f.chargesAmount} transport` : '';
        clearPendingSlot();
        return {
          handled: true,
          rewrittenQuery: `mandi patti ${f.quantity} ${f.unit || 'crates'} @ ${rate}${commPart}${chargePart}`,
        };
      }
    }
  }

  // 3. Resolve auction_qty (user replies with "40 crates" or "10 quintals" or "40")
  if (slot === 'auction_qty' && f.bidRate) {
    const qtyUnitMatch =
      /(\d+(?:\.\d+)?)\s*(crates?|boxes?|quintals?|qtls?|bags?|kgs?|ಕ್ರೇಟ್|ಕ್ವಿಂಟಾಲ್|क्रेट|क्विंटल|கிரேட்|குவிண்டால்|క్రేట్|క్వింటాల్|ക്രേറ്റ്|ക്വിന്റൽ)?/i.exec(
        rawQuery.replace(/,/g, '')
      );
    if (qtyUnitMatch) {
      const qty = Number(qtyUnitMatch[1]);
      if (Number.isFinite(qty) && qty > 0) {
        const unit = qtyUnitMatch[2] || f.unit || 'crates';
        const crop = f.cropName || 'tomato';
        clearPendingSlot();
        return {
          handled: true,
          rewrittenQuery: `auction bid ${f.bidRate} per ${f.unit || 'crate'} ${qty} ${unit} ${crop}`,
        };
      }
    }
  }

  // 4. Resolve tempo_fare (user replies with "1500" or "1500 rupees")
  if (slot === 'tempo_fare' && f.tempoMembersRaw) {
    const fareMatch = /(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)/i.exec(rawQuery.replace(/,/g, ''));
    if (fareMatch) {
      const fare = Number(fareMatch[1]);
      if (Number.isFinite(fare) && fare > 0) {
        clearPendingSlot();
        return {
          handled: true,
          rewrittenQuery: `${f.tempoMembersRaw}, tempo ${fare}`,
        };
      }
    }
  }

  // Unrelated utterance -> decrement turnsRemaining and auto-clear after 2 unrelated turns
  conversationState.turnsRemaining -= 1;
  if (conversationState.turnsRemaining <= 0) {
    clearPendingSlot();
  }
  return { handled: false };
}
