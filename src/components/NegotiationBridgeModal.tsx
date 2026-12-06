import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import { PortableHorizontalBar } from './PortableHorizontalBar';
import { notifyDataChanged } from '../db/dataChangeBus';
import { addFinanceEntry } from '../db/financeRepo';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { formatINR, todayDateString } from '../utils/format';
import { shareTextMessage } from '../utils/share';
import { getVaaniLangNativeBadge, localizePlaceLabel } from '../vaani/locationService';
import {
  buildDualLanguageDealSlip,
  INITIAL_DEAL_STATE,
  NegotiationDealState,
  NegotiationSpeaker,
  NegotiationTurn,
  parseTradeUtterance,
  translateTradeUtteranceAsync,
  updateDealState,
} from '../vaani/negotiationBridge';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import { VaaniLang, VaaniLocation } from '../vaani/types';
import { localizeCropByNameOrId, localizeUnitWord } from '../vaani/vaaniI18n';
import {
  POST_TTS_ECHO_GUARD_MS,
  stopAllVoiceActivity,
  unlockWebAudio,
  useVaaniVoice,
  VAANI_RATE_NORMAL,
} from '../vaani/voiceService';

const PRIMARY_GREEN = '#1B5E20';
const BUYER_BLUE = '#0D47A1';
const LANG_OPTIONS: VaaniLang[] = [
  'kn-IN',
  'ta-IN',
  'te-IN',
  'ml-IN',
  'hi-IN',
  'en-IN',
  'kn-en',
];

interface BridgeModalStrings {
  title: string;
  subtitle: string;
  sellerLabel: string;
  buyerLabel: string;
  dealSummaryTitle: string;
  cropLabel: string;
  qtyLabel: string;
  rateLabel: string;
  totalLabel: string;
  statusOpen: string;
  statusLocked: string;
  emptyHint: string;
  sellerSpeakPrefix: string;
  buyerSpeakPrefix: string;
  listeningNow: string;
  stopListening: string;
  replay: string;
  stopAudio: string;
  lockShareBtn: string;
  saveFinanceBtn: string;
  savedFinanceBtn: string;
  resetBtn: string;
  typeOfferPlaceholder: string;
  sendAsSeller: string;
  sendAsBuyer: string;
  sharedToast: string;
  savedToast: string;
  noDealToast: string;
  sampleSellerOffer: string;
  sampleBuyerCounter: string;
  sampleAccept: string;
  autoRelayOn: string;
  autoRelayOff: string;
  autoRelayHint: string;
}

const MODAL_STRINGS: Record<VaaniLang, BridgeModalStrings> = {
  'en-IN': {
    title: 'Border-Mandi Trade Bridge',
    subtitle: '2-Way Live Interpreter — Numbers & Crops Locked',
    sellerLabel: 'Seller',
    buyerLabel: 'Buyer',
    dealSummaryTitle: 'Live Deal Summary',
    cropLabel: 'Crop',
    qtyLabel: 'Qty',
    rateLabel: 'Offer Rate',
    totalLabel: 'Total',
    statusOpen: 'Negotiating',
    statusLocked: 'Deal Locked',
    emptyHint: 'Tap Seller Speak or Buyer Speak below. BS Vaani translates immediately and speaks aloud to the other party.',
    sellerSpeakPrefix: 'Seller Speak',
    buyerSpeakPrefix: 'Buyer Speak',
    listeningNow: 'Listening…',
    stopListening: 'Stop',
    replay: 'Replay',
    stopAudio: 'Stop',
    lockShareBtn: 'Lock & WhatsApp Slip',
    saveFinanceBtn: 'Save to Finance',
    savedFinanceBtn: 'Saved to Finance',
    resetBtn: 'Reset',
    typeOfferPlaceholder: 'Or type trade offer (e.g. 40 crates tomato 450 final)…',
    sendAsSeller: 'Seller',
    sendAsBuyer: 'Buyer',
    sharedToast: 'Dual-language deal slip ready to share.',
    savedToast: 'Agreed deal saved to Finance ledger.',
    noDealToast: 'Add quantity and rate first to lock or save the deal.',
    sampleSellerOffer: '40 crates tomato 450 final',
    sampleBuyerCounter: '40 crates tomato 420',
    sampleAccept: 'Ok deal confirmed 440',
    autoRelayOn: 'Auto-Relay: ON',
    autoRelayOff: 'Auto-Relay: OFF',
    autoRelayHint: 'Auto-switches mic to the other side after speaking',
  },
  'kn-IN': {
    title: 'ಗಡಿ-ಮಂಡಿ ವ್ಯಾಪಾರ ಸೇತುವೆ',
    subtitle: 'ದ್ವಿಮುಖ ನೇರ ಅನುವಾದಕ — ಸಂಖ್ಯೆ ಮತ್ತು ಬೆಳೆ ಸುರಕ್ಷಿತ',
    sellerLabel: 'ಮಾರಾಟಗಾರ',
    buyerLabel: 'ಖರೀದಿದಾರ',
    dealSummaryTitle: 'ನೇರ ವ್ಯಾಪಾರ ಸಾರಾಂಶ',
    cropLabel: 'ಬೆಳೆ',
    qtyLabel: 'ಪ್ರಮಾಣ',
    rateLabel: 'ದರ',
    totalLabel: 'ಒಟ್ಟು',
    statusOpen: 'ಮಾತುಕತೆ',
    statusLocked: 'ಡೀಲ್ ಪಕ್ಕಾ',
    emptyHint: 'ಕೆಳಗಿನ ಮಾರಾಟಗಾರ ಅಥವಾ ಖರೀದಿದಾರ ಮೈಕ್ ಒತ್ತಿ ಮಾತನಾಡಿ. ಬಿಎಸ್ ವಾಣಿ ತಕ್ಷಣ ಇನ್ನೊಬ್ಬರ ಭಾಷೆಯಲ್ಲಿ ಓದಿ ಹೇಳುತ್ತದೆ.',
    sellerSpeakPrefix: 'ಮಾರಾಟಗಾರ ಮಾತನಾಡಿ',
    buyerSpeakPrefix: 'ಖರೀದಿದಾರ ಮಾತನಾಡಿ',
    listeningNow: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ…',
    stopListening: 'ನಿಲ್ಲಿಸಿ',
    replay: 'ಮತ್ತೆ ಕೇಳಿ',
    stopAudio: 'ನಿಲ್ಲಿಸಿ',
    lockShareBtn: 'ಪಕ್ಕಾ ಮಾಡಿ ವಾಟ್ಸಾಪ್ ಸ್ಲಿಪ್',
    saveFinanceBtn: 'ಹಣಕಾಸಿನಲ್ಲಿ ಉಳಿಸಿ',
    savedFinanceBtn: 'ಹಣಕಾಸಿನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ',
    resetBtn: 'ಹೊಸದು',
    typeOfferPlaceholder: 'ಅಥವಾ ದರ ಟೈಪ್ ಮಾಡಿ (ಉದಾ: 40 ಕ್ರೇಟ್ ಟೊಮೆಟೊ 450 ಫೈನಲ್)…',
    sendAsSeller: 'ಮಾರಾಟಗಾರ',
    sendAsBuyer: 'ಖರೀದಿದಾರ',
    sharedToast: 'ದ್ವಿಭಾಷಾ ವ್ಯಾಪಾರ ಸ್ಲಿಪ್ ಹಂಚಿಕೊಳ್ಳಲು ಸಿದ್ಧವಾಗಿದೆ.',
    savedToast: 'ಒಪ್ಪಿದ ವ್ಯಾಪಾರ ಹಣಕಾಸು ದಾಖಲೆಯಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.',
    noDealToast: 'ಮೊದಲು ಪ್ರಮಾಣ ಮತ್ತು ದರವನ್ನು ಸೇರಿಸಿ.',
    sampleSellerOffer: '40 ಕ್ರೇಟ್ ಟೊಮೆಟೊ 450 ಫೈನಲ್',
    sampleBuyerCounter: '40 ಕ್ರೇಟ್ ಟೊಮೆಟೊ 420',
    sampleAccept: 'ಸರಿ ಡೀಲ್ ಪಕ್ಕಾ 440',
    autoRelayOn: 'ಆಟೋ-ರಿಲೇ: ಆನ್',
    autoRelayOff: 'ಆಟೋ-ರಿಲೇ: ಆಫ್',
    autoRelayHint: 'ಅನುವಾದ ಹೇಳಿದ ನಂತರ ಇನ್ನೊಬ್ಬರ ಮೈಕ್ ತಾನಾಗಿಯೇ ತೆರೆಯುತ್ತದೆ',
  },
  'kn-en': {
    title: 'Border-Mandi Trade Bridge',
    subtitle: '2-Way Live Interpreter — Numbers & Crops Locked',
    sellerLabel: 'Seller',
    buyerLabel: 'Buyer',
    dealSummaryTitle: 'Live Deal Summary',
    cropLabel: 'Crop',
    qtyLabel: 'Qty',
    rateLabel: 'Rate',
    totalLabel: 'Total',
    statusOpen: 'Negotiating',
    statusLocked: 'Deal Locked',
    emptyHint: 'Kelage Seller athava Buyer mic otti maatanadi. BS Vaani takshana inobbara bhasheyalli heluttade.',
    sellerSpeakPrefix: 'Seller Speak',
    buyerSpeakPrefix: 'Buyer Speak',
    listeningNow: 'Listening…',
    stopListening: 'Stop',
    replay: 'Replay',
    stopAudio: 'Stop',
    lockShareBtn: 'Lock & WhatsApp Slip',
    saveFinanceBtn: 'Save to Finance',
    savedFinanceBtn: 'Saved to Finance',
    resetBtn: 'Reset',
    typeOfferPlaceholder: 'Athava rate type maadi (e.g. 40 crates tomato 450 final)…',
    sendAsSeller: 'Seller',
    sendAsBuyer: 'Buyer',
    sharedToast: 'Dual-language deal slip ready.',
    savedToast: 'Deal saved to Finance ledger.',
    noDealToast: 'Modalu quantity mattu rate heli.',
    sampleSellerOffer: '40 crates tomato 450 final',
    sampleBuyerCounter: '40 crates tomato 420',
    sampleAccept: 'Ok deal confirmed 440',
    autoRelayOn: 'Auto-Relay: ON',
    autoRelayOff: 'Auto-Relay: OFF',
    autoRelayHint: 'Translation aadamele innobbara mic automatic open aagutte',
  },
  'te-IN': {
    title: 'సరిహద్దు మండీ ట్రేడ్ బ్రిడ్జ్',
    subtitle: 'రెండు వైపుల లైవ్ అనువాదకుడు — సంఖ్యలు ఖచ్చితంగా',
    sellerLabel: 'అమ్మకందారు',
    buyerLabel: 'కొనుగోలుదారు',
    dealSummaryTitle: 'లైవ్ డీల్ సారాంశం',
    cropLabel: 'పంట',
    qtyLabel: 'పరిమాణం',
    rateLabel: 'ధర',
    totalLabel: 'మొత్తం',
    statusOpen: 'చర్చలో ఉంది',
    statusLocked: 'డీల్ ఖాయం',
    emptyHint: 'కింద ఉన్న అమ్మకందారు లేదా కొనుగోలుదారు మైక్ నొక్కి మాట్లాడండి. బిఎస్ వాణి వెంటనే అవతలి వారి భాషలో వినిపిస్తుంది.',
    sellerSpeakPrefix: 'అమ్మకందారు మాట్లాడండి',
    buyerSpeakPrefix: 'కొనుగోలుదారు మాట్లాడండి',
    listeningNow: 'వింటోంది…',
    stopListening: 'ఆపు',
    replay: 'మళ్లీ వినండి',
    stopAudio: 'ఆపు',
    lockShareBtn: 'డీల్ ఖాయం & వాట్సాప్ స్లిప్',
    saveFinanceBtn: 'ఫైనాన్స్‌లో సేవ్',
    savedFinanceBtn: 'ఫైనాన్స్‌లో సేవ్ అయింది',
    resetBtn: 'కొత్తది',
    typeOfferPlaceholder: 'లేదా ధర టైప్ చేయండి (ఉదా: 40 క్రేట్లు టమాటా 450 ఫైనల్)…',
    sendAsSeller: 'అమ్మకందారు',
    sendAsBuyer: 'కొనుగోలుదారు',
    sharedToast: 'ద్విభాషా డీల్ స్లిప్ షేర్ చేయడానికి సిద్ధం.',
    savedToast: 'డీల్ ఫైనాన్స్ లెడ్జర్‌లో సేవ్ అయింది.',
    noDealToast: 'ముందుగా పరిమాణం మరియు ధర నమోదు చేయండి.',
    sampleSellerOffer: '40 క్రేట్లు టమాటా 450 ఫైనల్',
    sampleBuyerCounter: '40 క్రేట్లు టమాటా 420',
    sampleAccept: 'సరే డీల్ ఖాయం 440',
    autoRelayOn: 'ఆటో-రిలే: ఆన్',
    autoRelayOff: 'ఆటో-రిలే: ఆఫ్',
    autoRelayHint: 'అనువాదం వినిపించిన తర్వాత అవతలి వైపు మైక్ ఆటోమేటిక్‌గా తెరుచుకుంటుంది',
  },
  'ta-IN': {
    title: 'எல்லை-மண்டி வர்த்தக பாலம்',
    subtitle: 'இருவழி நேரடி மொழிபெயர்ப்பாளர் — எண்கள் துல்லியமாக',
    sellerLabel: 'விற்பனையாளர்',
    buyerLabel: 'வாங்குபவர்',
    dealSummaryTitle: 'நேரடி ஒப்பந்த சுருக்கம்',
    cropLabel: 'பயிர்',
    qtyLabel: 'அளவு',
    rateLabel: 'விலை',
    totalLabel: 'மொத்தம்',
    statusOpen: 'பேச்சுவார்த்தை',
    statusLocked: 'ஒப்பந்தம் உறுதி',
    emptyHint: 'கீழே விற்பனையாளர் அல்லது வாங்குபவர் மைக்கை அழுத்திப் பேசுங்கள். பிஎஸ் வாணி உடனே எதிர் தரப்பு மொழியில் வாசிக்கும்.',
    sellerSpeakPrefix: 'விற்பனையாளர் பேச',
    buyerSpeakPrefix: 'வாங்குபவர் பேச',
    listeningNow: 'கேட்கிறது…',
    stopListening: 'நிறுத்து',
    replay: 'மீண்டும் கேள்',
    stopAudio: 'நிறுத்து',
    lockShareBtn: 'உறுதி & வாட்ஸ்அப் சீட்டு',
    saveFinanceBtn: 'நிதியில் சேமி',
    savedFinanceBtn: 'நிதியில் சேமிக்கப்பட்டது',
    resetBtn: 'புதிது',
    typeOfferPlaceholder: 'அல்லது விலையை தட்டச்சு செய்யவும் (எ.கா: 40 கிரேட் தக்காளி 450)…',
    sendAsSeller: 'விற்பனையாளர்',
    sendAsBuyer: 'வாங்குபவர்',
    sharedToast: 'இருமொழி ஒப்பந்த சீட்டு பகிரத் தயார்.',
    savedToast: 'ஒப்பந்தம் நிதிப் பதிவில் சேமிக்கப்பட்டது.',
    noDealToast: 'முதலில் அளவு மற்றும் விலையைச் சேர்க்கவும்.',
    sampleSellerOffer: '40 கிரேட் தக்காளி 450 ஃபைனல்',
    sampleBuyerCounter: '40 கிரேட் தக்காளி 420',
    sampleAccept: 'சரி டீல் உறுதி 440',
    autoRelayOn: 'ஆட்டோ-ரிலே: ஆன்',
    autoRelayOff: 'ஆட்டோ-ரிலே: ஆஃப்',
    autoRelayHint: 'மொழிபெயர்ப்பு முடிந்ததும் எதிர் தரப்பு மைக் தானாகத் திறக்கும்',
  },
  'ml-IN': {
    title: 'അതിർത്തി മണ്ടി ട്രേഡ് ബ്രിഡ്ജ്',
    subtitle: 'ഇരുവശ തത്സമയ വിവർത്തകൻ — സംഖ്യകൾ കൃത്യമായി',
    sellerLabel: 'വിൽപ്പനക്കാരൻ',
    buyerLabel: 'വാങ്ങുന്നയാൾ',
    dealSummaryTitle: 'ലൈവ് ഡീൽ സംഗ്രഹം',
    cropLabel: 'വിള',
    qtyLabel: 'അളവ്',
    rateLabel: 'വില',
    totalLabel: 'ആകെ',
    statusOpen: 'ചർച്ച',
    statusLocked: 'ഡീൽ ഉറപ്പിച്ചു',
    emptyHint: 'താഴെയുള്ള വിൽപ്പനക്കാരൻ അല്ലെങ്കിൽ വാങ്ങുന്നയാൾ മൈക്ക് അമർത്തി സംസാരിക്കുക. ബിഎസ് വാണി ഉടൻ മറുഭാഷയിൽ വായിക്കും.',
    sellerSpeakPrefix: 'വിൽപ്പനക്കാരൻ സംസാരിക്കുക',
    buyerSpeakPrefix: 'വാങ്ങുന്നയാൾ സംസാരിക്കുക',
    listeningNow: 'കേൾക്കുന്നു…',
    stopListening: 'നിർത്തുക',
    replay: 'വീണ്ടും കേൾക്കുക',
    stopAudio: 'നിർത്തുക',
    lockShareBtn: 'ഉറപ്പിച്ച് വാട്ട്‌സ്ആപ്പ് സ്ലിപ്പ്',
    saveFinanceBtn: 'ഫിനാൻസിൽ സേവ്',
    savedFinanceBtn: 'ഫിനാൻസിൽ സേവ് ചെയ്തു',
    resetBtn: 'പുതിയത്',
    typeOfferPlaceholder: 'അല്ലെങ്കിൽ വില ടൈപ്പ് ചെയ്യുക (ഉദാ: 40 ക്രേറ്റ് തക്കാളി 450)…',
    sendAsSeller: 'വിൽപ്പനക്കാരൻ',
    sendAsBuyer: 'വാങ്ങുന്നയാൾ',
    sharedToast: 'ദ്വിഭാഷാ ഡീൽ സ്ലിപ്പ് പങ്കിടാൻ തയ്യാർ.',
    savedToast: 'ഡീൽ ഫിനാൻസ് ലെഡ്ജറിൽ സേവ് ചെയ്തു.',
    noDealToast: 'ആദ്യം അളവും വിലയും നൽകുക.',
    sampleSellerOffer: '40 ക്രേറ്റ് തക്കാളി 450 ഫൈനൽ',
    sampleBuyerCounter: '40 ക്രേറ്റ് തക്കാളി 420',
    sampleAccept: 'ശരി ഡീൽ ഉറപ്പിച്ചു 440',
    autoRelayOn: 'ഓട്ടോ-റിലേ: ഓൺ',
    autoRelayOff: 'ഓട്ടോ-റിലേ: ഓഫ്',
    autoRelayHint: 'വിവർത്തനം കേൾപ്പിച്ച ശേഷം മറുഭാഗത്തെ മൈക്ക് സ്വയം തുറക്കും',
  },
  'hi-IN': {
    title: 'बॉर्डर-मंडी ट्रेड ब्रिज',
    subtitle: 'दो-तरफा लाइव अनुवादक — भाव व संख्या सटीक',
    sellerLabel: 'विक्रेता',
    buyerLabel: 'खरीदार',
    dealSummaryTitle: 'लाइव सौदा सारांश',
    cropLabel: 'फसल',
    qtyLabel: 'मात्रा',
    rateLabel: 'भाव',
    totalLabel: 'कुल',
    statusOpen: 'बातचीत',
    statusLocked: 'सौदा पक्का',
    emptyHint: 'नीचे विक्रेता या खरीदार का माइक दबाकर बोलें। बीएस वाणी तुरंत दूसरे पक्ष की भाषा में बोलकर सुनाएगी।',
    sellerSpeakPrefix: 'विक्रेता बोलें',
    buyerSpeakPrefix: 'खरीदार बोलें',
    listeningNow: 'सुन रही हूँ…',
    stopListening: 'रोकें',
    replay: 'फिर सुनें',
    stopAudio: 'रोकें',
    lockShareBtn: 'पक्का करें व व्हाट्सएप पर्ची',
    saveFinanceBtn: 'फाइनेंस में सेव',
    savedFinanceBtn: 'फाइनेंस में सेव हो गया',
    resetBtn: 'नया',
    typeOfferPlaceholder: 'या भाव लिखें (जैसे: 40 क्रेट टमाटर 450 फाइनल)…',
    sendAsSeller: 'विक्रेता',
    sendAsBuyer: 'खरीदार',
    sharedToast: 'दो-भाषा सौदा पर्ची शेयर के लिए तैयार है।',
    savedToast: 'सौदा फाइनेंस लेजर में सेव हो गया।',
    noDealToast: 'पहले मात्रा और भाव दर्ज करें।',
    sampleSellerOffer: '40 क्रेट टमाटर 450 फाइनल',
    sampleBuyerCounter: '40 क्रेट टमाटर 420',
    sampleAccept: 'ठीक है सौदा पक्का 440',
    autoRelayOn: 'ऑटो-रिले: चालू',
    autoRelayOff: 'ऑटो-रिले: बंद',
    autoRelayHint: 'अनुवाद सुनाने के बाद दूसरे पक्ष का माइक अपने-आप खुल जाएगा',
  },
};

function defaultBuyerLangFor(sellerLang: VaaniLang): VaaniLang {
  if (sellerLang === 'kn-IN' || sellerLang === 'kn-en') return 'ta-IN';
  if (sellerLang === 'ta-IN') return 'kn-IN';
  if (sellerLang === 'te-IN') return 'kn-IN';
  if (sellerLang === 'ml-IN') return 'ta-IN';
  if (sellerLang === 'hi-IN') return 'kn-IN';
  return 'kn-IN';
}

export interface NegotiationBridgeModalProps {
  visible: boolean;
  uiLang: VaaniLang;
  initialBuyerLang?: VaaniLang | null;
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
  userLocation: VaaniLocation;
  onDealSaved?: () => void;
  onClose: () => void;
}

export function NegotiationBridgeModal({
  visible,
  uiLang,
  initialBuyerLang = null,
  db,
  ownerId,
  workspaceId,
  userLocation,
  onDealSaved,
  onClose,
}: NegotiationBridgeModalProps) {
  const insets = useSafeAreaInsets();
  const s = MODAL_STRINGS[uiLang] || MODAL_STRINGS['en-IN'];

  const [sellerLang, setSellerLang] = useState<VaaniLang>(uiLang);
  const [buyerLang, setBuyerLang] = useState<VaaniLang>(
    initialBuyerLang || defaultBuyerLangFor(uiLang)
  );
  const [activeSpeaker, setActiveSpeaker] = useState<NegotiationSpeaker>('seller');
  const [deal, setDeal] = useState<NegotiationDealState>(INITIAL_DEAL_STATE);
  const [turns, setTurns] = useState<NegotiationTurn[]>([]);
  const [draftText, setDraftText] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [savingFinance, setSavingFinance] = useState(false);
  const [dealSavedToFinance, setDealSavedToFinance] = useState(false);
  const [autoRelay, setAutoRelay] = useState(false);
  const [toast, setToast] = useState<string>('');

  const visibleRef = useRef(visible);
  const autoRelayRef = useRef(false);
  const autoRelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSpeakerRef = useRef<NegotiationSpeaker>('seller');
  const sellerLangRef = useRef<VaaniLang>(sellerLang);
  const buyerLangRef = useRef<VaaniLang>(buyerLang);
  const dealRef = useRef<NegotiationDealState>(deal);
  const turnSeqRef = useRef(1);
  const lastSubmissionRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const scrollRef = useRef<ScrollView | null>(null);
  const handleUtteranceRef = useRef<(raw: string, spk: NegotiationSpeaker) => Promise<void>>(
    async () => {}
  );

  const clearAutoRelayTimer = useCallback(() => {
    if (autoRelayTimerRef.current) {
      clearTimeout(autoRelayTimerRef.current);
      autoRelayTimerRef.current = null;
    }
  }, []);

  // Sync languages cleanly when modal opens
  const [prevOpenKey, setPrevOpenKey] = useState<string | null>(null);
  const openKey = visible ? `open::${uiLang}::${initialBuyerLang ?? ''}` : null;
  if (openKey !== prevOpenKey) {
    setPrevOpenKey(openKey);
    if (visible) {
      setSellerLang(uiLang);
      setBuyerLang(initialBuyerLang || defaultBuyerLangFor(uiLang));
    }
  }

  useEffect(() => {
    visibleRef.current = visible;
    if (!visible) {
      clearAutoRelayTimer();
      stopAllVoiceActivity('trade_bridge');
    }
  }, [clearAutoRelayTimer, visible]);

  useEffect(() => {
    return () => {
      clearAutoRelayTimer();
      stopAllVoiceActivity('trade_bridge');
    };
  }, [clearAutoRelayTimer]);

  useEffect(() => {
    autoRelayRef.current = autoRelay;
    if (!autoRelay) {
      clearAutoRelayTimer();
    }
  }, [autoRelay, clearAutoRelayTimer]);

  useEffect(() => {
    sellerLangRef.current = sellerLang;
  }, [sellerLang]);

  useEffect(() => {
    buyerLangRef.current = buyerLang;
  }, [buyerLang]);

  useEffect(() => {
    dealRef.current = deal;
  }, [deal]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3500);
  }, []);

  const voice = useVaaniVoice({
    ownerId: 'trade_bridge',
    lang: activeSpeaker === 'seller' ? sellerLang : buyerLang,
    speechRate: VAANI_RATE_NORMAL,
    liveTalkActive: false,
    onFinalTranscript: (transcript) => {
      void handleUtteranceRef.current(transcript, activeSpeakerRef.current);
    },
  });

  const processUtterance = useCallback(
    async (rawText: string, speaker: NegotiationSpeaker) => {
      const clean = rawText.trim();
      if (!clean) return;

      // Prevent duplicate rapid STT final submissions of the exact same utterance
      const dedupeKey = `${speaker}::${clean.toLowerCase()}`;
      const now = Date.now();
      if (
        lastSubmissionRef.current.key === dedupeKey &&
        now - lastSubmissionRef.current.at < 2500
      ) {
        return;
      }
      lastSubmissionRef.current = { key: dedupeKey, at: now };
      clearAutoRelayTimer();

      const sourceLang = speaker === 'seller' ? sellerLangRef.current : buyerLangRef.current;
      const targetLang = speaker === 'seller' ? buyerLangRef.current : sellerLangRef.current;

      const parsed = parseTradeUtterance(clean, speaker, dealRef.current);
      const nextDeal = updateDealState(dealRef.current, parsed);
      dealRef.current = nextDeal;
      setDeal(nextDeal);
      setDealSavedToFinance(false);
      setIsTranslating(true);

      try {
        const { translatedText, spokenTargetText } = await translateTradeUtteranceAsync(
          parsed,
          sourceLang,
          targetLang
        );
        if (!visibleRef.current) return;

        const turnId = `bridge-${Date.now()}-${turnSeqRef.current++}`;
        const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const nextTurn: NegotiationTurn = {
          id: turnId,
          speaker,
          sourceLang,
          targetLang,
          originalText: clean,
          translatedText,
          spokenTargetText,
          parsed,
          timestamp: ts,
        };

        setTurns((prev) => [...prev, nextTurn]);
        requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));

        const formattedSpeech = formatTextForSpeech(spokenTargetText, targetLang);
        const nextSpeaker: NegotiationSpeaker = speaker === 'seller' ? 'buyer' : 'seller';

        voice.speakMessage(
          turnId,
          formattedSpeech,
          targetLang,
          VAANI_RATE_NORMAL,
          () => {
            if (!visibleRef.current || !autoRelayRef.current || nextDeal.status === 'locked') {
              return;
            }
            clearAutoRelayTimer();
            autoRelayTimerRef.current = setTimeout(() => {
              autoRelayTimerRef.current = null;
              if (!visibleRef.current || !autoRelayRef.current) return;
              const nextMicLang =
                nextSpeaker === 'seller' ? sellerLangRef.current : buyerLangRef.current;
              activeSpeakerRef.current = nextSpeaker;
              setActiveSpeaker(nextSpeaker);
              void voice.startListening(nextMicLang, true);
            }, POST_TTS_ECHO_GUARD_MS);
          },
          false
        );
      } finally {
        setIsTranslating(false);
      }
    },
    [clearAutoRelayTimer, voice]
  );

  useEffect(() => {
    handleUtteranceRef.current = processUtterance;
  }, [processUtterance]);

  const handleMicPress = useCallback(
    (speaker: NegotiationSpeaker) => {
      unlockWebAudio();
      clearAutoRelayTimer();
      const targetMicLang = speaker === 'seller' ? sellerLangRef.current : buyerLangRef.current;
      if (voice.isListening && activeSpeakerRef.current === speaker) {
        voice.stopListening();
        return;
      }
      // Clear any previous transcript/audio state cleanly before starting fresh mic capture
      voice.stopAudio();
      voice.clearVoiceError();
      lastSubmissionRef.current = { key: '', at: 0 };
      activeSpeakerRef.current = speaker;
      setActiveSpeaker(speaker);
      void voice.startListening(targetMicLang, false);
    },
    [clearAutoRelayTimer, voice]
  );

  const handleSwapLanguages = useCallback(() => {
    const prevSeller = sellerLangRef.current;
    const prevBuyer = buyerLangRef.current;
    setSellerLang(prevBuyer);
    setBuyerLang(prevSeller);
  }, []);

  const handleReset = useCallback(() => {
    clearAutoRelayTimer();
    voice.stopAudio();
    voice.stopListening();
    dealRef.current = INITIAL_DEAL_STATE;
    setDeal(INITIAL_DEAL_STATE);
    setTurns([]);
    setDealSavedToFinance(false);
    setDraftText('');
  }, [clearAutoRelayTimer, voice]);

  const handleLockAndShare = useCallback(async () => {
    unlockWebAudio();
    if (deal.quantity === null && deal.latestRate === null) {
      showToast(s.noDealToast);
      return;
    }
    const lockedDeal: NegotiationDealState = { ...deal, status: 'locked' };
    dealRef.current = lockedDeal;
    setDeal(lockedDeal);

    const placeLabel = localizePlaceLabel(
      userLocation.placeName,
      userLocation.district,
      userLocation.state,
      uiLang
    );
    const slip = buildDualLanguageDealSlip({
      deal: lockedDeal,
      sellerLang,
      buyerLang,
      placeLabel,
    });
    await shareTextMessage(s.title, slip);
    showToast(s.sharedToast);
  }, [buyerLang, deal, s.noDealToast, s.sharedToast, s.title, sellerLang, showToast, uiLang, userLocation]);

  const handleSaveToFinance = useCallback(async () => {
    unlockWebAudio();
    if (!db || savingFinance || dealSavedToFinance) return;
    const total =
      deal.totalAmount ??
      (deal.quantity !== null && deal.latestRate !== null
        ? Math.round(deal.quantity * deal.latestRate * 100) / 100
        : null);
    if (!total || total <= 0) {
      showToast(s.noDealToast);
      return;
    }

    setSavingFinance(true);
    try {
      const cropName = deal.cropId
        ? localizeCropByNameOrId(deal.cropId, uiLang)
        : deal.cropRaw || 'Produce';
      const qtyStr = deal.quantity !== null ? `${deal.quantity} ${localizeUnitWord(deal.unit, uiLang)}` : '';
      const rateStr = deal.latestRate !== null ? `@ ${formatINR(deal.latestRate)}` : '';
      await addFinanceEntry(
        db,
        {
          type: 'income',
          amount: total,
          category: 'Produce Sale',
          date: todayDateString(),
          notes: `${s.title}: ${cropName} ${qtyStr} ${rateStr}`.trim(),
        },
        ownerId,
        workspaceId
      );
      notifyDataChanged('finance');
      setDeal((prev) => ({ ...prev, status: 'locked' }));
      setDealSavedToFinance(true);
      onDealSaved?.();
      showToast(s.savedToast);
    } finally {
      setSavingFinance(false);
    }
  }, [
    db,
    deal,
    dealSavedToFinance,
    onDealSaved,
    ownerId,
    s.noDealToast,
    s.savedToast,
    s.title,
    savingFinance,
    showToast,
    uiLang,
    workspaceId,
  ]);

  const displayCrop = deal.cropId
    ? localizeCropByNameOrId(deal.cropId, uiLang)
    : deal.cropRaw
      ? localizeCropByNameOrId(deal.cropRaw, uiLang)
      : '—';
  const displayQty =
    deal.quantity !== null
      ? `${deal.quantity} ${localizeUnitWord(deal.unit, uiLang)}`
      : '—';
  const displayRate = deal.latestRate !== null ? formatINR(deal.latestRate) : '—';
  const displayTotal = deal.totalAmount !== null ? formatINR(deal.totalAmount) : '—';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={() => {
        clearAutoRelayTimer();
        stopAllVoiceActivity('trade_bridge');
        onClose();
      }}
    >
      <View
        style={[
          styles.root,
          { paddingTop: Math.max(insets.top, Platform.OS === 'web' ? 12 : 8) },
        ]}
      >
        {/* Top Header */}
        <View style={styles.header}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="swap-horizontal" size={20} color="#FFFFFF" />
              <Text style={styles.headerTitle} numberOfLines={1}>
                {s.title}
              </Text>
            </View>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {s.subtitle}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={handleReset}
            accessibilityRole="button"
            accessibilityLabel={s.resetBtn}
          >
            <Ionicons name="refresh-outline" size={18} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => {
              clearAutoRelayTimer();
              stopAllVoiceActivity('trade_bridge');
              onClose();
            }}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Real-Time Auto-Relay Bar */}
        <View style={styles.relayBar}>
          <TouchableOpacity
            style={[styles.relayPill, autoRelay && styles.relayPillActive]}
            onPress={() => {
              unlockWebAudio();
              setAutoRelay((prev) => {
                const next = !prev;
                if (!next) {
                  clearAutoRelayTimer();
                }
                return next;
              });
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: autoRelay }}
          >
            <Ionicons
              name={autoRelay ? 'radio' : 'radio-outline'}
              size={14}
              color={autoRelay ? '#FFFFFF' : PRIMARY_GREEN}
            />
            <Text style={[styles.relayPillText, autoRelay && { color: '#FFFFFF' }]}>
              {autoRelay ? s.autoRelayOn : s.autoRelayOff}
            </Text>
          </TouchableOpacity>
          <Text style={styles.relayHint} numberOfLines={1}>
            {s.autoRelayHint}
          </Text>
        </View>

        {/* Dual Language Picker Bar (Seller ↔ Buyer) */}
        <View style={styles.langBar}>
          <View style={styles.langSide}>
            <Text style={styles.langSideLabel}>{s.sellerLabel}</Text>
            <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.langRow}>
              {LANG_OPTIONS.map((code) => {
                const active = sellerLang === code;
                return (
                  <TouchableOpacity
                    key={`s-${code}`}
                    style={[styles.langChip, active && styles.langChipSellerActive]}
                    onPress={() => setSellerLang(code)}
                  >
                    <Text style={[styles.langChipText, active && styles.langChipTextActive]}>
                      {getVaaniLangNativeBadge(code)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </PortableHorizontalBar>
          </View>

          <TouchableOpacity
            style={styles.swapBtn}
            onPress={handleSwapLanguages}
            accessibilityRole="button"
            accessibilityLabel="Swap languages"
          >
            <Ionicons name="swap-horizontal-outline" size={18} color={PRIMARY_GREEN} />
          </TouchableOpacity>

          <View style={styles.langSide}>
            <Text style={[styles.langSideLabel, { color: BUYER_BLUE }]}>{s.buyerLabel}</Text>
            <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.langRow}>
              {LANG_OPTIONS.map((code) => {
                const active = buyerLang === code;
                return (
                  <TouchableOpacity
                    key={`b-${code}`}
                    style={[styles.langChip, active && styles.langChipBuyerActive]}
                    onPress={() => setBuyerLang(code)}
                  >
                    <Text style={[styles.langChipText, active && styles.langChipTextActive]}>
                      {getVaaniLangNativeBadge(code)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </PortableHorizontalBar>
          </View>
        </View>

        {/* Live Locked Deal Summary Card */}
        <View style={styles.dealCard}>
          <View style={styles.dealCardHeader}>
            <View style={styles.dealHeaderLeft}>
              <Ionicons name="shield-checkmark-outline" size={16} color={PRIMARY_GREEN} />
              <Text style={styles.dealCardTitle}>{s.dealSummaryTitle}</Text>
            </View>
            <View
              style={[
                styles.statusPill,
                deal.status === 'locked' && styles.statusPillLocked,
              ]}
            >
              <Ionicons
                name={deal.status === 'locked' ? 'lock-closed' : 'pulse-outline'}
                size={12}
                color={deal.status === 'locked' ? '#FFFFFF' : PRIMARY_GREEN}
              />
              <Text
                style={[
                  styles.statusPillText,
                  deal.status === 'locked' && { color: '#FFFFFF' },
                ]}
              >
                {deal.status === 'locked' ? s.statusLocked : s.statusOpen}
              </Text>
            </View>
          </View>

          <View style={styles.dealMetricsRow}>
            <View style={styles.dealMetric}>
              <Text style={styles.dealMetricLabel}>{s.cropLabel}</Text>
              <Text style={styles.dealMetricVal} numberOfLines={1}>
                {displayCrop}
              </Text>
            </View>
            <View style={styles.dealMetric}>
              <Text style={styles.dealMetricLabel}>{s.qtyLabel}</Text>
              <Text style={styles.dealMetricVal} numberOfLines={1}>
                {displayQty}
              </Text>
            </View>
            <View style={styles.dealMetric}>
              <Text style={styles.dealMetricLabel}>{s.rateLabel}</Text>
              <Text style={styles.dealMetricVal} numberOfLines={1}>
                {displayRate}
              </Text>
            </View>
            <View style={styles.dealMetric}>
              <Text style={styles.dealMetricLabel}>{s.totalLabel}</Text>
              <Text style={[styles.dealMetricVal, { color: PRIMARY_GREEN }]} numberOfLines={1}>
                {displayTotal}
              </Text>
            </View>
          </View>
        </View>

        {/* 2-Way Live Transcript */}
        <ScrollView
          ref={scrollRef}
          style={styles.transcript}
          contentContainerStyle={styles.transcriptInner}
          keyboardShouldPersistTaps="handled"
        >
          {turns.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="chatbubbles-outline" size={32} color={PRIMARY_GREEN} />
              <Text style={styles.emptyText}>{s.emptyHint}</Text>
              <View style={styles.sampleRow}>
                <TouchableOpacity
                  style={styles.samplePill}
                  onPress={() => {
                    unlockWebAudio();
                    void processUtterance(s.sampleSellerOffer, 'seller');
                  }}
                >
                  <Ionicons name="mic-outline" size={13} color={PRIMARY_GREEN} />
                  <Text style={styles.samplePillText}>
                    {s.sellerLabel}: 40 · ₹450
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.samplePill, { borderColor: '#BBDEFB', backgroundColor: '#E3F2FD' }]}
                  onPress={() => {
                    unlockWebAudio();
                    void processUtterance(s.sampleBuyerCounter, 'buyer');
                  }}
                >
                  <Ionicons name="mic-outline" size={13} color={BUYER_BLUE} />
                  <Text style={[styles.samplePillText, { color: BUYER_BLUE }]}>
                    {s.buyerLabel}: ₹420
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            turns.map((turn) => {
              const isSeller = turn.speaker === 'seller';
              const isSpeakingThis = voice.isSpeaking && voice.speakingMessageId === turn.id;
              return (
                <View
                  key={turn.id}
                  style={[
                    styles.turnCard,
                    isSeller ? styles.turnCardSeller : styles.turnCardBuyer,
                  ]}
                >
                  <View style={styles.turnHeader}>
                    <View style={styles.turnBadges}>
                      <Text
                        style={[
                          styles.turnSpeaker,
                          { color: isSeller ? PRIMARY_GREEN : BUYER_BLUE },
                        ]}
                      >
                        {isSeller ? s.sellerLabel : s.buyerLabel} · {getVaaniLangNativeBadge(turn.sourceLang)}
                      </Text>
                      <Ionicons name="arrow-forward" size={12} color={MUTED} />
                      <Text style={styles.turnTargetLang}>
                        {getVaaniLangNativeBadge(turn.targetLang)}
                      </Text>
                    </View>
                    <Text style={styles.turnTime}>{turn.timestamp}</Text>
                  </View>

                  <Text style={styles.turnOriginal}>“{turn.originalText}”</Text>
                  <Text style={styles.turnTranslated}>{turn.translatedText}</Text>

                  <TouchableOpacity
                    style={[
                      styles.replayBtn,
                      isSpeakingThis && styles.replayBtnActive,
                    ]}
                    onPress={() => {
                      unlockWebAudio();
                      clearAutoRelayTimer();
                      if (isSpeakingThis) {
                        voice.stopAudio();
                      } else {
                        voice.speakMessage(
                          turn.id,
                          formatTextForSpeech(turn.spokenTargetText, turn.targetLang),
                          turn.targetLang,
                          VAANI_RATE_NORMAL
                        );
                      }
                    }}
                  >
                    <Ionicons
                      name={isSpeakingThis ? 'stop-circle' : 'volume-high'}
                      size={14}
                      color={isSpeakingThis ? '#FFFFFF' : PRIMARY_GREEN}
                    />
                    <Text
                      style={[
                        styles.replayBtnText,
                        isSpeakingThis && { color: '#FFFFFF' },
                      ]}
                    >
                      {isSpeakingThis ? s.stopAudio : s.replay} ({getVaaniLangNativeBadge(turn.targetLang)})
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })
          )}
          {isTranslating && (
            <View style={styles.toastBar}>
              <ActivityIndicator size="small" color={PRIMARY_GREEN} />
              <Text style={styles.toastText}>…</Text>
            </View>
          )}
        </ScrollView>

        {!!toast && (
          <View style={styles.toastBar}>
            <Ionicons name="checkmark-circle-outline" size={16} color={PRIMARY_GREEN} />
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        )}

        {/* Quick Text Fallback Input (for noisy mandis or desktop testing) */}
        <View style={styles.textBar}>
          <TextInput
            style={styles.textInput}
            value={draftText}
            onChangeText={setDraftText}
            placeholder={s.typeOfferPlaceholder}
            placeholderTextColor={MUTED}
            returnKeyType="send"
            onSubmitEditing={() => {
              if (!draftText.trim()) return;
              unlockWebAudio();
              void processUtterance(draftText, activeSpeakerRef.current);
              setDraftText('');
            }}
          />
          <TouchableOpacity
            style={styles.sendSellerMini}
            onPress={() => {
              if (!draftText.trim()) return;
              unlockWebAudio();
              void processUtterance(draftText, 'seller');
              setDraftText('');
            }}
          >
            <Text style={styles.sendMiniText}>{s.sendAsSeller}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.sendBuyerMini}
            onPress={() => {
              if (!draftText.trim()) return;
              unlockWebAudio();
              void processUtterance(draftText, 'buyer');
              setDraftText('');
            }}
          >
            <Text style={styles.sendMiniText}>{s.sendAsBuyer}</Text>
          </TouchableOpacity>
        </View>

        {/* Two Large Side-by-Side Mic Buttons: Seller Speak | Buyer Speak */}
        <View style={styles.micRow}>
          <TouchableOpacity
            style={[
              styles.bigMicBtn,
              styles.bigMicSeller,
              voice.isListening && activeSpeaker === 'seller' && styles.bigMicListening,
            ]}
            onPress={() => handleMicPress('seller')}
            activeOpacity={0.85}
          >
            <Ionicons
              name={voice.isListening && activeSpeaker === 'seller' ? 'stop' : 'mic'}
              size={22}
              color="#FFFFFF"
            />
            <Text style={styles.bigMicTitle} numberOfLines={1}>
              {voice.isListening && activeSpeaker === 'seller'
                ? s.listeningNow
                : `${s.sellerSpeakPrefix}`}
            </Text>
            <Text style={styles.bigMicSub} numberOfLines={1}>
              {getVaaniLangNativeBadge(sellerLang)}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.bigMicBtn,
              styles.bigMicBuyer,
              voice.isListening && activeSpeaker === 'buyer' && styles.bigMicListening,
            ]}
            onPress={() => handleMicPress('buyer')}
            activeOpacity={0.85}
          >
            <Ionicons
              name={voice.isListening && activeSpeaker === 'buyer' ? 'stop' : 'mic'}
              size={22}
              color="#FFFFFF"
            />
            <Text style={styles.bigMicTitle} numberOfLines={1}>
              {voice.isListening && activeSpeaker === 'buyer'
                ? s.listeningNow
                : `${s.buyerSpeakPrefix}`}
            </Text>
            <Text style={styles.bigMicSub} numberOfLines={1}>
              {getVaaniLangNativeBadge(buyerLang)}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Footer Actions: Lock & WhatsApp Dual-Language Slip + Save to Finance */}
        <View
          style={[
            styles.footerRow,
            { paddingBottom: Math.max(insets.bottom, 12) },
          ]}
        >
          <TouchableOpacity
            style={styles.shareSlipBtn}
            onPress={() => void handleLockAndShare()}
          >
            <Ionicons name="logo-whatsapp" size={17} color={PRIMARY_GREEN} />
            <Text style={styles.shareSlipText} numberOfLines={1}>
              {s.lockShareBtn}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.saveFinanceBtn,
              dealSavedToFinance && styles.saveFinanceBtnDone,
            ]}
            disabled={savingFinance || dealSavedToFinance}
            onPress={() => void handleSaveToFinance()}
          >
            {savingFinance ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons
                name={dealSavedToFinance ? 'checkmark-circle' : 'save-outline'}
                size={17}
                color="#FFFFFF"
              />
            )}
            <Text style={styles.saveFinanceText} numberOfLines={1}>
              {dealSavedToFinance ? s.savedFinanceBtn : s.saveFinanceBtn}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F2F7F3',
  },
  header: {
    backgroundColor: PRIMARY_GREEN,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: '#C8F7C5',
    fontSize: 11,
    marginTop: 2,
  },
  headerBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  langBar: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#DDE7DF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  langSide: {
    flex: 1,
    minWidth: 0,
  },
  langSideLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: PRIMARY_GREEN,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  langRow: {
    flexDirection: 'row',
    gap: 4,
  },
  langChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D6E2D9',
    backgroundColor: '#F7FAF7',
  },
  langChipSellerActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  langChipBuyerActive: {
    backgroundColor: BUYER_BLUE,
    borderColor: BUYER_BLUE,
  },
  langChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: INK,
  },
  langChipTextActive: {
    color: '#FFFFFF',
  },
  swapBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  dealCard: {
    margin: 10,
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  dealCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  dealHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dealCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: INK,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: LIGHT_GREEN,
  },
  statusPillLocked: {
    backgroundColor: PRIMARY_GREEN,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  dealMetricsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dealMetric: {
    flex: 1,
    backgroundColor: '#F7FAF7',
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E4EDE6',
  },
  dealMetricLabel: {
    fontSize: 10,
    color: MUTED,
    fontWeight: '700',
  },
  dealMetricVal: {
    fontSize: 13,
    fontWeight: '800',
    color: INK,
    marginTop: 2,
  },
  transcript: {
    flex: 1,
  },
  transcriptInner: {
    paddingHorizontal: 10,
    paddingBottom: 14,
    gap: 8,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    color: MUTED,
    textAlign: 'center',
    lineHeight: 19,
  },
  sampleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  samplePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
  },
  samplePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: PRIMARY_GREEN,
  },
  turnCard: {
    padding: 11,
    borderRadius: 13,
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
  },
  turnCardSeller: {
    borderColor: '#A5D6A7',
    backgroundColor: '#F3FBF4',
  },
  turnCardBuyer: {
    borderColor: '#90CAF9',
    backgroundColor: '#F3F8FE',
  },
  turnHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  turnBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  turnSpeaker: {
    fontSize: 11,
    fontWeight: '800',
  },
  turnTargetLang: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  turnTime: {
    fontSize: 10,
    color: MUTED,
  },
  turnOriginal: {
    fontSize: 12,
    color: MUTED,
    fontStyle: 'italic',
    marginBottom: 4,
  },
  turnTranslated: {
    fontSize: 14,
    fontWeight: '700',
    color: INK,
    lineHeight: 20,
  },
  replayBtn: {
    alignSelf: 'flex-start',
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C5DEC8',
  },
  replayBtnActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  replayBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: PRIMARY_GREEN,
  },
  toastBar: {
    marginHorizontal: 10,
    marginBottom: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#E8F5E9',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toastText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: PRIMARY_GREEN,
  },
  textBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#DDE7DF',
  },
  textInput: {
    flex: 1,
    backgroundColor: '#F5F9F6',
    borderWidth: 1,
    borderColor: '#D6E2D9',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    color: INK,
  },
  sendSellerMini: {
    backgroundColor: PRIMARY_GREEN,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
  },
  sendBuyerMini: {
    backgroundColor: BUYER_BLUE,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
  },
  sendMiniText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  micRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 6,
    backgroundColor: '#FFFFFF',
  },
  bigMicBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  bigMicSeller: {
    backgroundColor: PRIMARY_GREEN,
  },
  bigMicBuyer: {
    backgroundColor: BUYER_BLUE,
  },
  bigMicListening: {
    backgroundColor: '#C62828',
  },
  bigMicTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  bigMicSub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 10,
    paddingTop: 6,
    backgroundColor: '#FFFFFF',
  },
  shareSlipBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    backgroundColor: LIGHT_GREEN,
  },
  shareSlipText: {
    fontSize: 12,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  saveFinanceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: GREEN,
  },
  saveFinanceBtnDone: {
    backgroundColor: '#388E3C',
  },
  saveFinanceText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  relayBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#EAF4EC',
    borderBottomWidth: 1,
    borderBottomColor: '#D6E7D9',
  },
  relayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PRIMARY_GREEN,
    backgroundColor: '#FFFFFF',
  },
  relayPillActive: {
    backgroundColor: PRIMARY_GREEN,
  },
  relayPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  relayHint: {
    flex: 1,
    fontSize: 11,
    color: '#3F5A45',
    fontWeight: '600',
  },
});
