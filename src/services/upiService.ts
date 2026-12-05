import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FarmProfile } from '../db/schema';
import type { VaaniLang } from '../vaani/types';

export const UPI_SETTINGS_STORAGE_KEY = '@bhoomi_upi_settings_v1';

export interface UpiSettings {
  upiId: string;
  payeeName: string;
  defaultNote: string;
  updatedAt?: string;
}

export interface UpiPayUriParams {
  upiId: string;
  payeeName?: string;
  amount?: number;
  note?: string;
}

export interface UpiUiStrings {
  cardTitle: string;
  cardSubtitle: string;
  upiIdLabel: string;
  upiIdPlaceholder: string;
  payeeNameLabel: string;
  payeeNamePlaceholder: string;
  defaultNoteLabel: string;
  defaultNotePlaceholder: string;
  saveBtn: string;
  savingBtn: string;
  savedMsg: string;
  clearedMsg: string;
  invalidUpiError: string;
  requiredUpiError: string;
  zeroFeeBadge: string;
  zeroFeeNote: string;
  setUpiTriggerBtn: string;
  editUpiTriggerBtn: string;
  cancelBtn: string;
  showUpiQrBtn: string;
  hideUpiQrBtn: string;
  payDirectHeading: string;
  payNowLinkLabel: string;
  upiIdShortLabel: string;
  scanAnyUpiAppHint: string;
  dynamicQrPairedTitle: string;
  pdfBillQrTitle: string;
  khataSettleHint: string;
}

const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

const EMPTY_UPI_SETTINGS: UpiSettings = {
  upiId: '',
  payeeName: '',
  defaultNote: '',
};

let cachedUpiSettings: UpiSettings = { ...EMPTY_UPI_SETTINGS };
let hydratedFromStorage = false;
const listeners = new Set<(settings: UpiSettings) => void>();

function normalizeSettings(input?: Partial<UpiSettings> | null): UpiSettings {
  return {
    upiId: typeof input?.upiId === 'string' ? input.upiId.trim() : '',
    payeeName: typeof input?.payeeName === 'string' ? input.payeeName.trim().slice(0, 60) : '',
    defaultNote:
      typeof input?.defaultNote === 'string' ? input.defaultNote.trim().slice(0, 50) : '',
    ...(typeof input?.updatedAt === 'string' && input.updatedAt ? { updatedAt: input.updatedAt } : {}),
  };
}

function notifyListeners(next: UpiSettings): void {
  listeners.forEach((listener) => {
    try {
      listener(next);
    } catch {
      // ignore subscriber errors
    }
  });
}

/**
 * Validates standard Indian UPI VPA format (`name@bank`).
 */
export function validateUpiId(upiId: string): boolean {
  const clean = (upiId || '').trim();
  if (!clean) return false;
  return UPI_ID_REGEX.test(clean);
}

/**
 * Synchronously returns the latest cached UPI settings (populated once `getUpiSettings()` runs).
 */
export function getCachedUpiSettings(): UpiSettings {
  return { ...cachedUpiSettings };
}

/**
 * Reads persisted shopkeeper/wholesaler UPI settings from AsyncStorage.
 */
export async function getUpiSettings(): Promise<UpiSettings> {
  try {
    const raw = await AsyncStorage.getItem(UPI_SETTINGS_STORAGE_KEY);
    if (!raw) {
      hydratedFromStorage = true;
      return { ...cachedUpiSettings };
    }
    const parsed = JSON.parse(raw) as Partial<UpiSettings>;
    cachedUpiSettings = normalizeSettings(parsed);
    hydratedFromStorage = true;
    return { ...cachedUpiSettings };
  } catch {
    hydratedFromStorage = true;
    return { ...cachedUpiSettings };
  }
}

export function isUpiSettingsHydrated(): boolean {
  return hydratedFromStorage;
}

/**
 * Persists shopkeeper/wholesaler UPI settings to AsyncStorage and notifies all active subscribers.
 */
export async function saveUpiSettings(input: Partial<UpiSettings>): Promise<UpiSettings> {
  const merged = normalizeSettings({
    ...cachedUpiSettings,
    ...input,
    updatedAt: new Date().toISOString(),
  });
  cachedUpiSettings = merged;
  hydratedFromStorage = true;
  try {
    await AsyncStorage.setItem(UPI_SETTINGS_STORAGE_KEY, JSON.stringify(merged));
  } catch (err) {
    console.warn('[upiService] Could not persist UPI settings:', err);
  }
  notifyListeners({ ...merged });
  return { ...merged };
}

export function subscribeUpiSettings(listener: (settings: UpiSettings) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Merges `upiService` AsyncStorage settings with `farmProfile` fallback so existing
 * owner profiles and newly saved UPI settings stay in sync everywhere.
 */
export function resolveEffectiveUpiSettings(
  stored: UpiSettings | null | undefined,
  farmProfile?: Pick<FarmProfile, 'upiId' | 'shopName' | 'farmName'> | null,
  workspaceName?: string
): UpiSettings {
  const storedUpi = stored?.upiId?.trim() || '';
  const profileUpi = farmProfile?.upiId?.trim() || '';
  const upiId = storedUpi || profileUpi;

  const payeeName =
    stored?.payeeName?.trim() ||
    farmProfile?.shopName?.trim() ||
    farmProfile?.farmName?.trim() ||
    workspaceName?.trim() ||
    'BS Vaani Shop';

  const defaultNote = stored?.defaultNote?.trim() || '';

  return {
    upiId,
    payeeName,
    defaultNote,
    ...(stored?.updatedAt ? { updatedAt: stored.updatedAt } : {}),
  };
}

/**
 * Builds a standard NPCI dynamic UPI payment URI:
 * `upi://pay?pa=...&pn=...&am=...&cu=INR&tn=...`
 */
export function buildUpiPayUri(params: UpiPayUriParams): string {
  const cleanUpi = (params.upiId || '').trim();
  if (!cleanUpi) return '';

  const cleanName = ((params.payeeName || '').trim() || 'BS Vaani Shop').slice(0, 60);
  const numericAmount =
    typeof params.amount === 'number' && Number.isFinite(params.amount)
      ? Math.max(0, Math.round(params.amount * 100) / 100)
      : 0;
  const cleanNote = ((params.note || '').trim() || 'Produce Bill').slice(0, 50);

  const queryParts: string[] = [
    `pa=${encodeURIComponent(cleanUpi)}`,
    `pn=${encodeURIComponent(cleanName)}`,
  ];

  if (numericAmount > 0) {
    queryParts.push(`am=${encodeURIComponent(numericAmount.toFixed(2))}`);
  }

  queryParts.push('cu=INR');
  queryParts.push(`tn=${encodeURIComponent(cleanNote)}`);

  return `upi://pay?${queryParts.join('&')}`;
}

export const UPI_UI_STRINGS: Record<VaaniLang, UpiUiStrings> = {
  'en-IN': {
    cardTitle: 'Shop UPI Payment Setup',
    cardSubtitle: 'Receive exact bill & khata payments directly into your bank with 0% gateway fee.',
    upiIdLabel: 'Shop UPI ID',
    upiIdPlaceholder: 'e.g. myshop@okaxis or 9876543210@ybl',
    payeeNameLabel: 'Payee / Shop Name',
    payeeNamePlaceholder: 'e.g. Sri Basaveshwara Vegetables',
    defaultNoteLabel: 'Default Payment Note (Optional)',
    defaultNotePlaceholder: 'e.g. Fresh Produce Bill',
    saveBtn: 'Save UPI Setup',
    savingBtn: 'Saving…',
    savedMsg: 'UPI payment details saved. Dynamic 0%-fee UPI QR is now active.',
    clearedMsg: 'UPI ID cleared.',
    invalidUpiError: 'Enter a valid UPI ID in name@bank format (e.g. shop@okaxis).',
    requiredUpiError: 'Please enter your UPI ID first (e.g. shop@ybl).',
    zeroFeeBadge: '0% Fee • Direct UPI',
    zeroFeeNote: '0% gateway fee — direct to bank',
    setUpiTriggerBtn: 'Set UPI ID',
    editUpiTriggerBtn: 'Edit UPI',
    cancelBtn: 'Cancel',
    showUpiQrBtn: 'Show UPI QR',
    hideUpiQrBtn: 'Hide UPI QR',
    payDirectHeading: 'Pay Direct via UPI',
    payNowLinkLabel: 'UPI Payment Link',
    upiIdShortLabel: 'UPI ID',
    scanAnyUpiAppHint: 'Scan with PhonePe, Google Pay, Paytm, or BHIM to pay the exact locked amount.',
    dynamicQrPairedTitle: 'Dynamic UPI QR',
    pdfBillQrTitle: 'PDF Bill QR',
    khataSettleHint: 'Customer can scan now to settle pending udhaar directly to your bank.',
  },
  'kn-IN': {
    cardTitle: 'ಅಂಗಡಿ UPI ಪಾವತಿ ಸೆಟಪ್',
    cardSubtitle: '0% ಗೇಟ್‌ವೇ ಶುಲ್ಕದೊಂದಿಗೆ ನಿಖರ ಬಿಲ್ ಮತ್ತು ಖಾತಾ ಹಣವನ್ನು ನೇರವಾಗಿ ನಿಮ್ಮ ಬ್ಯಾಂಕ್‌ಗೆ ಪಡೆಯಿರಿ.',
    upiIdLabel: 'ಅಂಗಡಿ UPI ID',
    upiIdPlaceholder: 'ಉದಾ. myshop@okaxis ಅಥವಾ 9876543210@ybl',
    payeeNameLabel: 'ಸ್ವೀಕರಿಸುವವರ / ಅಂಗಡಿ ಹೆಸರು',
    payeeNamePlaceholder: 'ಉದಾ. ಶ್ರೀ ಬಸವೇಶ್ವರ ತರಕಾರಿ ಅಂಗಡಿ',
    defaultNoteLabel: 'ಡೀಫಾಲ್ಟ್ ಪಾವತಿ ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)',
    defaultNotePlaceholder: 'ಉದಾ. ತಾಜಾ ತರಕಾರಿ ಬಿಲ್',
    saveBtn: 'UPI ಸೆಟಪ್ ಉಳಿಸಿ',
    savingBtn: 'ಉಳಿಸಲಾಗುತ್ತಿದೆ…',
    savedMsg: 'UPI ವಿವರ ಉಳಿಸಲಾಗಿದೆ. 0% ಶುಲ್ಕದ ಡೈನಾಮಿಕ್ UPI QR ಈಗ ಸಕ್ರಿಯವಾಗಿದೆ.',
    clearedMsg: 'UPI ID ತೆರವುಗೊಳಿಸಲಾಗಿದೆ.',
    invalidUpiError: 'ಸರಿಯಾದ name@bank ಮಾದರಿಯ UPI ID ನಮೂದಿಸಿ (ಉದಾ. shop@okaxis).',
    requiredUpiError: 'ದಯವಿಟ್ಟು ಮೊದಲು ನಿಮ್ಮ UPI ID ನಮೂದಿಸಿ (ಉದಾ. shop@ybl).',
    zeroFeeBadge: '0% ಶುಲ್ಕ • ನೇರ UPI',
    zeroFeeNote: '0% ಗೇಟ್‌ವೇ ಶುಲ್ಕ — ನೇರ ಬ್ಯಾಂಕ್ ಖಾತೆಗೆ',
    setUpiTriggerBtn: 'UPI ID ಹೊಂದಿಸಿ',
    editUpiTriggerBtn: 'UPI ಬದಲಿಸಿ',
    cancelBtn: 'ರದ್ದು',
    showUpiQrBtn: 'UPI QR ತೋರಿಸಿ',
    hideUpiQrBtn: 'UPI QR ಮರೆಮಾಡಿ',
    payDirectHeading: 'ನೇರ UPI ಪಾವತಿ',
    payNowLinkLabel: 'UPI ಪಾವತಿ ಲಿಂಕ್',
    upiIdShortLabel: 'UPI ID',
    scanAnyUpiAppHint: 'ನಿಖರ ಮೊತ್ತ ಪಾವತಿಸಲು PhonePe, GPay, Paytm ಅಥವಾ BHIM ಮೂಲಕ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ.',
    dynamicQrPairedTitle: 'ಡೈನಾಮಿಕ್ UPI QR',
    pdfBillQrTitle: 'PDF ಬಿಲ್ QR',
    khataSettleHint: 'ಬಾಕಿ ಉದ್ರಿ ಹಣವನ್ನು ತಕ್ಷಣ ನಿಮ್ಮ ಬ್ಯಾಂಕ್‌ಗೆ ಪಾವತಿಸಲು ಗ್ರಾಹಕರು ಇಲ್ಲಿ ಸ್ಕ್ಯಾನ್ ಮಾಡಬಹುದು.',
  },
  'kn-en': {
    cardTitle: 'Shop UPI Payment Setup',
    cardSubtitle: '0% gateway fee jothe exact bill mattu khata hana nera nimma bank ge padeyiri.',
    upiIdLabel: 'Shop UPI ID',
    upiIdPlaceholder: 'e.g. myshop@okaxis athava 9876543210@ybl',
    payeeNameLabel: 'Payee / Angadi Hesaru',
    payeeNamePlaceholder: 'e.g. Sri Basaveshwara Vegetables',
    defaultNoteLabel: 'Default Payment Note (Optional)',
    defaultNotePlaceholder: 'e.g. Fresh Produce Bill',
    saveBtn: 'UPI Setup Save Maadi',
    savingBtn: 'Save aagtide…',
    savedMsg: 'UPI details save aagide. 0% fee Dynamic UPI QR eega active ide.',
    clearedMsg: 'UPI ID clear maadalagide.',
    invalidUpiError: 'Sariyada name@bank UPI ID haaki (e.g. shop@okaxis).',
    requiredUpiError: 'Modalu nimma UPI ID enter maadi (e.g. shop@ybl).',
    zeroFeeBadge: '0% Fee • Direct UPI',
    zeroFeeNote: '0% gateway fee — nera bank account ge',
    setUpiTriggerBtn: 'UPI ID Set Maadi',
    editUpiTriggerBtn: 'UPI Edit',
    cancelBtn: 'Cancel',
    showUpiQrBtn: 'UPI QR Torisi',
    hideUpiQrBtn: 'UPI QR Hide Maadi',
    payDirectHeading: 'Direct UPI Payment',
    payNowLinkLabel: 'UPI Payment Link',
    upiIdShortLabel: 'UPI ID',
    scanAnyUpiAppHint: 'Exact amount pay maadakke PhonePe, GPay, Paytm athava BHIM inda scan maadi.',
    dynamicQrPairedTitle: 'Dynamic UPI QR',
    pdfBillQrTitle: 'PDF Bill QR',
    khataSettleHint: 'Pending udhaar takshana nimma bank ge pay maadakke customer illi scan maadabahudu.',
  },
  'te-IN': {
    cardTitle: 'దుకాణం UPI చెల్లింపు సెటప్',
    cardSubtitle: '0% గేట్‌వే రుసుముతో ఖచ్చితమైన బిల్లు & ఖాతా డబ్బును నేరుగా మీ బ్యాంకులో పొందండి.',
    upiIdLabel: 'దుకాణం UPI ID',
    upiIdPlaceholder: 'ఉదా. myshop@okaxis లేదా 9876543210@ybl',
    payeeNameLabel: 'స్వీకర్త / దుకాణం పేరు',
    payeeNamePlaceholder: 'ఉదా. శ్రీ లక్ష్మి కూరగాయల దుకాణం',
    defaultNoteLabel: 'డిఫాల్ట్ చెల్లింపు గమనిక (ఐచ్ఛికం)',
    defaultNotePlaceholder: 'ఉదా. తాజా కూరగాయల బిల్లు',
    saveBtn: 'UPI సెటప్ సేవ్ చేయండి',
    savingBtn: 'సేవ్ అవుతోంది…',
    savedMsg: 'UPI వివరాలు సేవ్ అయ్యాయి. 0% రుసుము డైనమిక్ UPI QR ఇప్పుడు సిద్ధం.',
    clearedMsg: 'UPI ID తొలగించబడింది.',
    invalidUpiError: 'సరైన name@bank ఫార్మాట్‌లో UPI ID నమోదు చేయండి (ఉదా. shop@okaxis).',
    requiredUpiError: 'ముందుగా మీ UPI ID నమోదు చేయండి (ఉదా. shop@ybl).',
    zeroFeeBadge: '0% రుసుము • నేరుగా UPI',
    zeroFeeNote: '0% గేట్‌వే రుసుము — నేరుగా బ్యాంకు ఖాతాకు',
    setUpiTriggerBtn: 'UPI ID సెట్ చేయండి',
    editUpiTriggerBtn: 'UPI మార్చండి',
    cancelBtn: 'రద్దు',
    showUpiQrBtn: 'UPI QR చూపించు',
    hideUpiQrBtn: 'UPI QR దాచు',
    payDirectHeading: 'UPI ద్వారా నేరుగా చెల్లించండి',
    payNowLinkLabel: 'UPI చెల్లింపు లింక్',
    upiIdShortLabel: 'UPI ID',
    scanAnyUpiAppHint: 'ఖచ్చితమైన మొత్తం చెల్లించడానికి PhonePe, GPay, Paytm లేదా BHIM తో స్కాన్ చేయండి.',
    dynamicQrPairedTitle: 'డైనమిక్ UPI QR',
    pdfBillQrTitle: 'PDF బిల్లు QR',
    khataSettleHint: 'బాకీ ఉన్న ఉధార్‌ను వెంటనే మీ బ్యాంకుకు చెల్లించడానికి కస్టమర్ ఇక్కడ స్కాన్ చేయవచ్చు.',
  },
  'ta-IN': {
    cardTitle: 'கடை UPI கட்டண அமைப்பு',
    cardSubtitle: '0% கட்டணத்துடன் சரியான பில் & கணக்குத் தொகையை நேரடியாக உங்கள் வங்கியில் பெறுங்கள்.',
    upiIdLabel: 'கடை UPI ID',
    upiIdPlaceholder: 'எ.கா. myshop@okaxis அல்லது 9876543210@ybl',
    payeeNameLabel: 'பெறுநர் / கடை பெயர்',
    payeeNamePlaceholder: 'எ.கா. ஸ்ரீ முருகன் காய்கறி கடை',
    defaultNoteLabel: 'இயல்புநிலை கட்டண குறிப்பு (விருப்பம்)',
    defaultNotePlaceholder: 'எ.கா. புதிய காய்கறி பில்',
    saveBtn: 'UPI அமைப்பைச் சேமி',
    savingBtn: 'சேமிக்கிறது…',
    savedMsg: 'UPI விவரங்கள் சேமிக்கப்பட்டன. 0% கட்டண டைனமிக் UPI QR செயல்படுத்தப்பட்டது.',
    clearedMsg: 'UPI ID நீக்கப்பட்டது.',
    invalidUpiError: 'சரியான name@bank வடிவத்தில் UPI ID உள்ளிடவும் (எ.கா. shop@okaxis).',
    requiredUpiError: 'முதலில் உங்கள் UPI ID-ஐ உள்ளிடவும் (எ.கா. shop@ybl).',
    zeroFeeBadge: '0% கட்டணம் • நேரடி UPI',
    zeroFeeNote: '0% கேட்வே கட்டணம் — நேரடியாக வங்கிக்கு',
    setUpiTriggerBtn: 'UPI ID அமைக்கவும்',
    editUpiTriggerBtn: 'UPI திருத்து',
    cancelBtn: 'ரத்து',
    showUpiQrBtn: 'UPI QR காட்டு',
    hideUpiQrBtn: 'UPI QR மறை',
    payDirectHeading: 'நேரடி UPI கட்டணம்',
    payNowLinkLabel: 'UPI கட்டண இணைப்பு',
    upiIdShortLabel: 'UPI ID',
    scanAnyUpiAppHint: 'சரியான தொகையைச் செலுத்த PhonePe, GPay, Paytm அல்லது BHIM மூலம் ஸ்கேன் செய்யவும்.',
    dynamicQrPairedTitle: 'டைனமிக் UPI QR',
    pdfBillQrTitle: 'PDF பில் QR',
    khataSettleHint: 'நிலுவை கடனை உடனடியாக வங்கியில் செலுத்த வாடிக்கையாளர் இங்கு ஸ்கேன் செய்யலாம்.',
  },
  'ml-IN': {
    cardTitle: 'കടയുടെ UPI പേയ്‌മെന്റ് സജ്ജീകരണം',
    cardSubtitle: '0% ഗേറ്റ്‌വേ ഫീസോടെ കൃത്യമായ ബിൽ & ഖാത തുക നേരിട്ട് നിങ്ങളുടെ ബാങ്കിലേക്ക് സ്വീകരിക്കൂ.',
    upiIdLabel: 'കടയുടെ UPI ID',
    upiIdPlaceholder: 'ഉദാ. myshop@okaxis അല്ലെങ്കിൽ 9876543210@ybl',
    payeeNameLabel: 'സ്വീകർത്താവിന്റെ / കടയുടെ പേര്',
    payeeNamePlaceholder: 'ഉദാ. ഹരിത പച്ചക്കറി കട',
    defaultNoteLabel: 'ഡിഫോൾട്ട് പേയ്‌മെന്റ് കുറിപ്പ് (ഐച്ഛികം)',
    defaultNotePlaceholder: 'ഉദാ. പച്ചക്കറി ബിൽ',
    saveBtn: 'UPI സജ്ജീകരണം സേവ് ചെയ്യുക',
    savingBtn: 'സേവ് ചെയ്യുന്നു…',
    savedMsg: 'UPI വിവരങ്ങൾ സേവ് ചെയ്തു. 0% ഫീസ് ഡൈനാമിക് UPI QR ഇപ്പോൾ സജീവമാണ്.',
    clearedMsg: 'UPI ID മായ്ച്ചു.',
    invalidUpiError: 'ശരിയായ name@bank രൂപത്തിൽ UPI ID നൽകുക (ഉദാ. shop@okaxis).',
    requiredUpiError: 'ആദ്യം നിങ്ങളുടെ UPI ID നൽകുക (ഉദാ. shop@ybl).',
    zeroFeeBadge: '0% ഫീസ് • നേരിട്ട് UPI',
    zeroFeeNote: '0% ഗേറ്റ്‌വേ ഫീസ് — നേരിട്ട് ബാങ്ക് അക്കൗണ്ടിലേക്ക്',
    setUpiTriggerBtn: 'UPI ID സജ്ജമാക്കുക',
    editUpiTriggerBtn: 'UPI തിരുത്തുക',
    cancelBtn: 'റദ്ദാക്കുക',
    showUpiQrBtn: 'UPI QR കാണിക്കുക',
    hideUpiQrBtn: 'UPI QR മറയ്ക്കുക',
    payDirectHeading: 'നേരിട്ട് UPI വഴി അടയ്ക്കുക',
    payNowLinkLabel: 'UPI പേയ്‌മെന്റ് ലിങ്ക്',
    upiIdShortLabel: 'UPI ID',
    scanAnyUpiAppHint: 'കൃത്യമായ തുക അടയ്ക്കാൻ PhonePe, GPay, Paytm അല്ലെങ്കിൽ BHIM വഴി സ്കാൻ ചെയ്യുക.',
    dynamicQrPairedTitle: 'ഡൈനാമിക് UPI QR',
    pdfBillQrTitle: 'PDF ബിൽ QR',
    khataSettleHint: 'ബാക്കി ഉധാർ തുക ഉടൻ നിങ്ങളുടെ ബാങ്കിലേക്ക് അടയ്ക്കാൻ ഉപഭോക്താവിന് ഇവിടെ സ്കാൻ ചെയ്യാം.',
  },
  'hi-IN': {
    cardTitle: 'दुकान UPI भुगतान सेटअप',
    cardSubtitle: '0% गेटवे शुल्क के साथ सटीक बिल और खाता भुगतान सीधे अपने बैंक खाते में प्राप्त करें।',
    upiIdLabel: 'दुकान की UPI ID',
    upiIdPlaceholder: 'उदा. myshop@okaxis या 9876543210@ybl',
    payeeNameLabel: 'प्राप्तकर्ता / दुकान का नाम',
    payeeNamePlaceholder: 'उदा. श्री गणेश सब्जी भंडार',
    defaultNoteLabel: 'डिफ़ॉल्ट भुगतान नोट (वैकल्पिक)',
    defaultNotePlaceholder: 'उदा. ताज़ा सब्जी बिल',
    saveBtn: 'UPI सेटअप सेव करें',
    savingBtn: 'सेव हो रहा है…',
    savedMsg: 'UPI विवरण सेव हो गए। 0% शुल्क डायनामिक UPI QR अब सक्रिय है।',
    clearedMsg: 'UPI ID हटा दी गई।',
    invalidUpiError: 'सही name@bank प्रारूप में UPI ID दर्ज करें (उदा. shop@okaxis)।',
    requiredUpiError: 'कृपया पहले अपनी UPI ID दर्ज करें (उदा. shop@ybl)।',
    zeroFeeBadge: '0% शुल्क • सीधा UPI',
    zeroFeeNote: '0% गेटवे शुल्क — सीधे बैंक खाते में',
    setUpiTriggerBtn: 'UPI ID सेट करें',
    editUpiTriggerBtn: 'UPI बदलें',
    cancelBtn: 'रद्द करें',
    showUpiQrBtn: 'UPI QR दिखाएँ',
    hideUpiQrBtn: 'UPI QR छिपाएँ',
    payDirectHeading: 'सीधे UPI से भुगतान करें',
    payNowLinkLabel: 'UPI भुगतान लिंक',
    upiIdShortLabel: 'UPI ID',
    scanAnyUpiAppHint: 'सटीक राशि चुकाने के लिए PhonePe, GPay, Paytm या BHIM से स्कैन करें।',
    dynamicQrPairedTitle: 'डायनामिक UPI QR',
    pdfBillQrTitle: 'PDF बिल QR',
    khataSettleHint: 'ग्राहक बकाया उधार सीधे आपके बैंक में चुकाने के लिए अभी स्कैन कर सकते हैं।',
  },
};

export function getUpiUiStrings(lang: VaaniLang): UpiUiStrings {
  return UPI_UI_STRINGS[lang] || UPI_UI_STRINGS['en-IN'];
}

/**
 * Formats a clean, localized UPI payment section with clickable `upi://pay?...` link,
 * UPI ID, and "0% gateway fee — direct to bank" note for WhatsApp receipts and slips.
 */
export function formatUpiPaymentSection(params: UpiPayUriParams, lang: VaaniLang): string {
  const cleanUpi = (params.upiId || '').trim();
  if (!cleanUpi) return '';
  const ui = getUpiUiStrings(lang);
  const uri = buildUpiPayUri(params);
  if (!uri) return '';

  return [
    `${ui.payDirectHeading} (${ui.zeroFeeNote}):`,
    `${ui.upiIdShortLabel}: ${cleanUpi}`,
    `${ui.payNowLinkLabel}: ${uri}`,
  ].join('\n');
}
