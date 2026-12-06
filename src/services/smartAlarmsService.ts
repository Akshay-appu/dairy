import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import { listDairyCows } from '../db/dairyShieldRepo';
import { listSprayLogs } from '../db/farmOpsRepo';
import {
  deleteSmartAlarm,
  listSmartAlarms,
  normalizeHhmm,
  saveSmartAlarm,
  toggleSmartAlarm,
  updateSmartAlarmRingtone,
  type SmartAlarmCategory,
  type SmartAlarmRecord,
  type SmartAlarmRoleScope,
} from '../db/smartAlarmsRepo';
import {
  loadDefaultAlarmRingtone,
  normalizeAlarmRingtoneId,
  type AlarmRingtoneId,
} from './alarmRingtoneService';
import { normalizeIndicDigits } from '../utils/billing';
import { todayDateString } from '../utils/format';
import { getDailyPulseUiStrings } from '../vaani/dailyPulseI18n';
import type { VaaniLedgerContext } from '../vaani/localLedgerService';
import type { SuggestedSmartAlarm, VaaniLang, VaaniReply, VaaniRole } from '../vaani/types';
import {
  cancelSmartAlarmNotification,
  scheduleSmartAlarmNotification,
} from './notifications';

export interface SmartAlarmPreset {
  roleScope: Exclude<SmartAlarmRoleScope, 'all'>;
  category: SmartAlarmCategory;
  triggerTimeHhmm: string;
  repeatDaily: boolean;
  title: Record<VaaniLang, string>;
  voiceMessage: Record<VaaniLang, string>;
}

export const SMART_ALARM_ROLE_PRESETS: SmartAlarmPreset[] = [
  // --- WHOLESALER ---
  {
    roleScope: 'wholesaler',
    category: 'po_gatecheck',
    triggerTimeHhmm: '05:00',
    repeatDaily: true,
    title: {
      'en-IN': '5 AM PO Gate-Check Delivery Audit',
      'kn-IN': 'ಬೆಳಿಗ್ಗೆ 5 ಗಂಟೆ ಪಿಒ ಗೇಟ್-ಚೆಕ್',
      'kn-en': '5 AM PO Gate-Check Audit',
      'te-IN': 'ఉదయం 5 గం. PO గేట్-చెక్ ఆడిట్',
      'ta-IN': 'காலை 5 மணி PO கேட்-செக்',
      'ml-IN': 'രാവിലെ 5 മണി PO ഗേറ്റ്-ചെക്ക്',
      'hi-IN': 'सुबह 5 बजे PO गेट-चेक जांच',
    },
    voiceMessage: {
      'en-IN': 'Time for 5 AM Gate-Check. Verify received supplier quantities, damaged crates, and actual rates.',
      'kn-IN': 'ಬೆಳಿಗ್ಗೆ 5 ಗಂಟೆಯ ಗೇಟ್-ಚೆಕ್ ಸಮಯ. ಪೂರೈಕೆದಾರರಿಂದ ಬಂದ ಪ್ರಮಾಣ, ಹಾಳಾದ ಕ್ರೇಟ್ ಮತ್ತು ನಿಜ ದರ ಪರಿಶೀಲಿಸಿ.',
      'kn-en': 'Beligge 5 gante Gate-Check time. Supplier inda banda quantity mattu rate check maadi.',
      'te-IN': 'ఉదయం 5 గంటల గేట్-చెక్ సమయం. సప్లయర్ నుండి వచ్చిన పరిమాణం మరియు అసలు ధర తనిఖీ చేయండి.',
      'ta-IN': 'காலை 5 மணி கேட்-செக் நேரம். சப்ளையர் கொண்டு வந்த அளவு மற்றும் உண்மை விலையைச் சரிபார்க்கவும்.',
      'ml-IN': 'രാവിലെ 5 മണി ഗേറ്റ്-ചെക്ക് സമയം. സപ്ലയർ നൽകിയ അളവും യഥാർത്ഥ വിലയും പരിശോധിക്കുക.',
      'hi-IN': 'सुबह 5 बजे गेट-चेक का समय है। सप्लायर से मिली मात्रा, खराब क्रेट और असली भाव जांचें।',
    },
  },
  {
    roleScope: 'wholesaler',
    category: 'order_dispatch',
    triggerTimeHhmm: '08:30',
    repeatDaily: true,
    title: {
      'en-IN': 'Pending Customer & Retail Order Dispatch',
      'kn-IN': 'ಬಾಕಿ ಗ್ರಾಹಕ & ಚಿಲ್ಲರೆ ಆರ್ಡರ್ ರವಾನೆ',
      'kn-en': 'Pending Orders Dispatch Check',
      'te-IN': 'పెండింగ్ కస్టమర్ & రిటైల్ ఆర్డర్ డిస్పాచ్',
      'ta-IN': 'நிலுவை வாடிக்கையாளர் & சில்லறை ஆர்டர்',
      'ml-IN': 'ബാക്കി കസ്റ്റമർ & റീട്ടെയിൽ ഓർഡർ',
      'hi-IN': 'बकाया ग्राहक व रिटेल ऑर्डर डिस्पैच',
    },
    voiceMessage: {
      'en-IN': 'Check your Connected Orders Inbox and dispatch pending customer and retail restock orders.',
      'kn-IN': 'ನಿಮ್ಮ ಆರ್ಡರ್ ಇನ್‌ಬಾಕ್ಸ್ ಪರಿಶೀಲಿಸಿ ಬಾಕಿ ಗ್ರಾಹಕ ಮತ್ತು ಚಿಲ್ಲರೆ ಆರ್ಡರ್‌ಗಳನ್ನು ಕಳುಹಿಸಿ.',
      'kn-en': 'Nimma Orders Inbox check maadi pending customer mattu retail orders dispatch maadi.',
      'te-IN': 'మీ ఆర్డర్ ఇన్‌బాక్స్ తనిఖీ చేసి పెండింగ్ కస్టమర్ మరియు రిటైల్ ఆర్డర్లు పంపండి.',
      'ta-IN': 'உங்கள் ஆர்டர் இன்பாக்ஸைச் சரிபார்த்து நிலுவை வாடிக்கையாளர் மற்றும் சில்லறை ஆர்டர்களை அனுப்பவும்.',
      'ml-IN': 'നിങ്ങളുടെ ഓർഡർ ഇൻബോക്സ് പരിശോധിച്ച് ബാക്കി ഓർഡറുകൾ അയക്കുക.',
      'hi-IN': 'अपना ऑर्डर इनबॉक्स जांचें और बकाया ग्राहक व रिटेल रीस्टॉक ऑर्डर भेजें।',
    },
  },
  {
    roleScope: 'wholesaler',
    category: 'khata_followup',
    triggerTimeHhmm: '18:00',
    repeatDaily: true,
    title: {
      'en-IN': 'Supplier Payment & Udhaar Follow-up',
      'kn-IN': 'ಪೂರೈಕೆದಾರರ ಪಾವತಿ & ಉಧಾರ್ ಪರಿಶೀಲನೆ',
      'kn-en': 'Supplier Payment & Udhaar Check',
      'te-IN': 'సప్లయర్ చెల్లింపు & ఉధార్ ఫాలో-అప్',
      'ta-IN': 'சப்ளையர் பணம் & பாக்கி பின்தொடரல்',
      'ml-IN': 'സപ്ലയർ പെയ്മെന്റ് & ബാക്കി പരിശോധന',
      'hi-IN': 'सप्लायर भुगतान व उधार फॉलो-अप',
    },
    voiceMessage: {
      'en-IN': 'Review pending supplier payables and send zero-fee UPI reminders to overdue Khata buyers.',
      'kn-IN': 'ಬಾಕಿ ಪೂರೈಕೆದಾರರ ಪಾವತಿ ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಬಾಕಿ ಖಾತಾ ಗ್ರಾಹಕರಿಗೆ ಯುಪಿಐ ಜ್ಞಾಪನೆ ಕಳುಹಿಸಿ.',
      'kn-en': 'Pending supplier payable check maadi mattu khata buyers ge UPI reminder kalisi.',
      'te-IN': 'పెండింగ్ సప్లయర్ చెల్లింపులు తనిఖీ చేసి ఖాతా బాకీదారులకు UPI రిమైండర్ పంపండి.',
      'ta-IN': 'நிலுவை சப்ளையர் தொகையைச் சரிபார்த்து பாக்கி வாடிக்கையாளர்களுக்கு UPI நினைவூட்டல் அனுப்பவும்.',
      'ml-IN': 'സപ്ലയർ ബാക്കി പരിശോധിക്കുകയും ഖാത ബാക്കിയുള്ളവർക്ക് UPI ഓർമ്മപ്പെടുത്തൽ അയക്കുകയും ചെയ്യുക.',
      'hi-IN': 'बकाया सप्लायर भुगतान जांचें और उधार ग्राहकों को शून्य-शुल्क UPI रिमाइंडर भेजें।',
    },
  },
  {
    roleScope: 'wholesaler',
    category: 'galla_close',
    triggerTimeHhmm: '21:00',
    repeatDaily: true,
    title: {
      'en-IN': 'Evening Galla Cash Tally',
      'kn-IN': 'ಸಂಜೆ ಗಲ್ಲಾ ನಗದು ಲೆಕ್ಕ',
      'kn-en': 'Evening Galla Cash Tally',
      'te-IN': 'సాయంత్రం గల్లా నగదు లెక్క',
      'ta-IN': 'மாலை கல்லா பணக் கணக்கு',
      'ml-IN': 'വൈകുന്നേരം ഗല്ല കാഷ് കണക്ക്',
      'hi-IN': 'शाम गल्ला नकद हिसाब',
    },
    voiceMessage: {
      'en-IN': 'Time to close your evening Galla. Check today’s cash-in, expenses, and net wholesale margin.',
      'kn-IN': 'ಸಂಜೆಯ ಗಲ್ಲಾ ಲೆಕ್ಕ ಮುಗಿಸುವ ಸಮಯ. ಇಂದಿನ ಒಳಬಂದ ಹಣ, ಖರ್ಚು ಮತ್ತು ನಿವ್ವಳ ಲಾಭ ಪರಿಶೀಲಿಸಿ.',
      'kn-en': 'Sanje Galla close maaduva time. Indina cash-in, kharchu mattu net profit check maadi.',
      'te-IN': 'సాయంత్రం గల్లా మూసివేసే సమయం. నేటి ఆదాయం, ఖర్చులు మరియు నికర లాభం తనిఖీ చేయండి.',
      'ta-IN': 'மாலை கல்லா கணக்கை முடிக்கும் நேரம். இன்றைய வரவு, செலவு மற்றும் நிகர லாபத்தைச் சரிபார்க்கவும்.',
      'ml-IN': 'വൈകുന്നേരത്തെ ഗല്ല കണക്കെടുപ്പ് സമയം. ഇന്നത്തെ വരവ്, ചെലവ്, ലാഭം എന്നിവ പരിശോധിക്കുക.',
      'hi-IN': 'शाम का गल्ला बंद करने का समय है। आज की आवक, खर्च और शुद्ध मुनाफा जांचें।',
    },
  },

  // --- RETAILER ---
  {
    roleScope: 'retailer',
    category: 'restock',
    triggerTimeHhmm: '07:00',
    repeatDaily: true,
    title: {
      'en-IN': 'Morning Wholesaler Restock (BS-RESTOCK)',
      'kn-IN': 'ಬೆಳಿಗ್ಗೆ ಹೋಲ್‌ಸೇಲ್ ರೀಸ್ಟಾಕ್ (BS-RESTOCK)',
      'kn-en': 'Morning Wholesaler Restock',
      'te-IN': 'ఉదయం హోల్‌సేల్ రీస్టాక్ (BS-RESTOCK)',
      'ta-IN': 'காலை மொத்த ரீஸ்டாக் (BS-RESTOCK)',
      'ml-IN': 'രാവിലെ ഹോൾസെയിൽ റീസ്റ്റോക്ക്',
      'hi-IN': 'सुबह होलसेल रीस्टॉक (BS-RESTOCK)',
    },
    voiceMessage: {
      'en-IN': 'Send your morning retail restock list to your wholesaler before mandi stock runs out.',
      'kn-IN': 'ಮಂಡಿ ಮಾಲು ಮುಗಿಯುವ ಮೊದಲು ನಿಮ್ಮ ಹೋಲ್‌ಸೇಲ್‌ಗೆ ಬೆಳಗಿನ ರೀಸ್ಟಾಕ್ ಪಟ್ಟಿ ಕಳುಹಿಸಿ.',
      'kn-en': 'Mandi stock mugiyuva modalu wholesaler ge morning restock list kalisi.',
      'te-IN': 'మండీ సరుకు అయిపోకముందే మీ హోల్‌సేలర్‌కు ఉదయం రీస్టాక్ జాబితా పంపండి.',
      'ta-IN': 'மண்டி சரக்கு முடிவதற்குள் மொத்த விற்பனையாளருக்கு காலை ரீஸ்டாக் பட்டியலை அனுப்பவும்.',
      'ml-IN': 'മണ്ടി സാധനങ്ങൾ തീരുന്നതിന് മുമ്പ് ഹോൾസെയിലർക്ക് റീസ്റ്റോക്ക് ലിസ്റ്റ് അയക്കുക.',
      'hi-IN': 'मंडी का माल खत्म होने से पहले अपने होलसेलर को सुबह की रीस्टॉक लिस्ट भेजें।',
    },
  },
  {
    roleScope: 'retailer',
    category: 'khata_followup',
    triggerTimeHhmm: '17:30',
    repeatDaily: true,
    title: {
      'en-IN': 'Khata Udhaar Collection (0%-Fee UPI)',
      'kn-IN': 'ಖಾತಾ ಉಧಾರ್ ವಸೂಲಿ (0%-ಶುಲ್ಕ ಯುಪಿಐ)',
      'kn-en': 'Khata Udhaar Collection',
      'te-IN': 'ఖాతా ఉధార్ వసూలు (0%-ఫీజు UPI)',
      'ta-IN': 'கணக்கு பாக்கி வசூல் (0%-கட்டண UPI)',
      'ml-IN': 'ഖാത ബാക്കി പിരിവ് (0%-ഫീസ് UPI)',
      'hi-IN': 'खाता उधार वसूली (0%-शुल्क UPI)',
    },
    voiceMessage: {
      'en-IN': 'Check pending Khata customers and send polite zero-fee UPI payment slips on WhatsApp.',
      'kn-IN': 'ಬಾಕಿ ಖಾತಾ ಗ್ರಾಹಕರನ್ನು ಪರಿಶೀಲಿಸಿ ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ 0% ಶುಲ್ಕದ ಯುಪಿಐ ಸ್ಲಿಪ್ ಕಳುಹಿಸಿ.',
      'kn-en': 'Pending Khata customers check maadi WhatsApp nalli UPI payment slip kalisi.',
      'te-IN': 'పెండింగ్ ఖాతా కస్టమర్లను తనిఖీ చేసి వాట్సాప్‌లో UPI స్లిప్ పంపండి.',
      'ta-IN': 'நிலுவை கணக்கு வாடிக்கையாளர்களைச் சரிபார்த்து வாட்ஸ்அப்பில் UPI சீட்டு அனுப்பவும்.',
      'ml-IN': 'ബാക്കി ഖാത ഉപഭോക്താക്കൾക്ക് വാട്ട്‌സ്ആപ്പിൽ UPI സ്ലിപ്പ് അയക്കുക.',
      'hi-IN': 'बकाया खाता ग्राहकों को जांचें और व्हाट्सएप पर शून्य-शुल्क UPI पर्ची भेजें।',
    },
  },
  {
    roleScope: 'retailer',
    category: 'spoilage_clearance',
    triggerTimeHhmm: '18:30',
    repeatDaily: true,
    title: {
      'en-IN': 'Evening Perishable Clearance Check',
      'kn-IN': 'ಸಂಜೆ ತರಕಾರಿ ಕ್ಲಿಯರೆನ್ಸ್ ಪರಿಶೀಲನೆ',
      'kn-en': 'Evening Spoilage Clearance Check',
      'te-IN': 'సాయంత్రం కూరగాయల క్లియరెన్స్ చెక్',
      'ta-IN': 'மாலை காய்கறி கிளியரன்ஸ் சரிபார்ப்பு',
      'ml-IN': 'വൈകുന്നേരം പച്ചക്കറി ക്ലിയറൻസ്',
      'hi-IN': 'शाम जल्दी खराब माल क्लियरेंस जांच',
    },
    voiceMessage: {
      'en-IN': 'Check leafy greens and ripe tomatoes for evening clearance discount to prevent overnight wastage.',
      'kn-IN': 'ರಾತ್ರಿ ಹಾಳಾಗುವುದನ್ನು ತಡೆಯಲು ಸೊಪ್ಪು ಮತ್ತು ಹಣ್ಣಾದ ಟೊಮೆಟೊಗೆ ಸಂಜೆ ರಿಯಾಯಿತಿ ದರ ಹಾಕಿ.',
      'kn-en': 'Ratri halaguvudannu tadeyakke soppu mattu tomato ge evening clearance rate haaki.',
      'te-IN': 'రాత్రి పాడవకుండా ఆకుకూరలు మరియు పండిన టమాటాలకు సాయంత్రం తగ్గింపు ధర పెట్టండి.',
      'ta-IN': 'இரவு வீணாவதைத் தடுக்க கீரை மற்றும் பழுத்த தக்காளிக்கு மாலை தள்ளுபடி விலை வையுங்கள்.',
      'ml-IN': 'രാത്രി കേടാകാതിരിക്കാൻ ഇലക്കറികൾക്കും തക്കാളിക്കും വൈകുന്നേരത്തെ കിഴിവ് നൽകുക.',
      'hi-IN': 'रात में नुकसान से बचने के लिए हरी पत्तेदार सब्जियों और पके टमाटर पर शाम की छूट लगाएं।',
    },
  },
  {
    roleScope: 'retailer',
    category: 'galla_close',
    triggerTimeHhmm: '21:30',
    repeatDaily: true,
    title: {
      'en-IN': 'Shop Closing Galla Tally',
      'kn-IN': 'ಅಂಗಡಿ ಮುಚ್ಚುವ ಗಲ್ಲಾ ಲೆಕ್ಕ',
      'kn-en': 'Shop Closing Galla Tally',
      'te-IN': 'షాప్ క్లోజింగ్ గల్లా లెక్క',
      'ta-IN': 'கடை மூடும் கல்லா கணக்கு',
      'ml-IN': 'കട അടയ്ക്കുന്ന ഗല്ല കണക്ക്',
      'hi-IN': 'दुकान बंद गल्ला हिसाब',
    },
    voiceMessage: {
      'en-IN': 'Before closing the shop, tally today’s Quick Bills, UPI collections, and net Galla cash.',
      'kn-IN': 'ಅಂಗಡಿ ಮುಚ್ಚುವ ಮೊದಲು ಇಂದಿನ ಕ್ವಿಕ್ ಬಿಲ್, ಯುಪಿಐ ಮತ್ತು ಗಲ್ಲಾ ನಗದು ಲೆಕ್ಕ ನೋಡಿ.',
      'kn-en': 'Shop close maaduva modalu indina Quick Bills, UPI mattu Galla cash tally maadi.',
      'te-IN': 'షాప్ మూసే ముందు నేటి క్విక్ బిల్స్, UPI మరియు గల్లా నగదు సరిచూసుకోండి.',
      'ta-IN': 'கடையை மூடும் முன் இன்றைய குவிக் பில், UPI மற்றும் கல்லா பணத்தைச் சரிபார்க்கவும்.',
      'ml-IN': 'കട അടയ്ക്കുന്നതിന് മുമ്പ് ഇന്നത്തെ ക്വിക്ക് ബില്ലുകളും ഗല്ല കാഷും ഒത്തുനോക്കുക.',
      'hi-IN': 'दुकान बंद करने से पहले आज के क्विक बिल, UPI और गल्ला नकद का मिलान करें।',
    },
  },

  // --- FARMER ---
  {
    roleScope: 'farmer',
    category: 'milk_pour',
    triggerTimeHhmm: '05:30',
    repeatDaily: true,
    title: {
      'en-IN': 'Morning Milk Pour & Chill-Clock',
      'kn-IN': 'ಬೆಳಗಿನ ಹಾಲು ಕರೆಯುವ & ಚಿಲ್-ಕ್ಲಾಕ್',
      'kn-en': 'Morning Milk Pour & Chill-Clock',
      'te-IN': 'ఉదయం పాలు & చిల్-క్లాక్ అలారం',
      'ta-IN': 'காலை பால் & சில்-கிளாக் அலாரம்',
      'ml-IN': 'രാവിലെ പാൽ & ചിൽ-ക്ലോക്ക്',
      'hi-IN': 'सुबह दूध दुहाई व चिल-क्लॉक',
    },
    voiceMessage: {
      'en-IN': 'Log your morning milk pour in Dairy Shield and start the Chill-Clock to keep milk fresh.',
      'kn-IN': 'ಡೈರಿ ಶೀಲ್ಡ್‌ನಲ್ಲಿ ಬೆಳಗಿನ ಹಾಲಿನ ಲೀಟರ್ ದಾಖಲಿಸಿ ಮತ್ತು ಚಿಲ್-ಕ್ಲಾಕ್ ಪ್ರಾರಂಭಿಸಿ.',
      'kn-en': 'Dairy Shield nalli beligge milk pour log maadi mattu Chill-Clock start maadi.',
      'te-IN': 'డెయిరీ షీల్డ్‌లో ఉదయం పాలు నమోదు చేసి చిల్-క్లాక్ ప్రారంభించండి.',
      'ta-IN': 'டெய்ரி ஷீல்டில் காலை பால் அளவைப் பதிவு செய்து சில்-கிளாக் தொடங்கவும்.',
      'ml-IN': 'ഡെയറി ഷീൽഡിൽ രാവിലത്തെ പാൽ രേഖപ്പെടുത്തി ചിൽ-ക്ലോക്ക് തുടങ്ങുക.',
      'hi-IN': 'डेयरी शील्ड में सुबह का दूध दर्ज करें और दूध ताजा रखने के लिए चिल-क्लॉक चालू करें।',
    },
  },
  {
    roleScope: 'farmer',
    category: 'phi_harvest',
    triggerTimeHhmm: '07:00',
    repeatDaily: true,
    title: {
      'en-IN': 'Irrigation & Weather Spray Window',
      'kn-IN': 'ನೀರಾವರಿ & ಹವಾಮಾನ ಸಿಂಪಡಣೆ ಸಮಯ',
      'kn-en': 'Irrigation & Spray Window Check',
      'te-IN': 'నీటిపారుదల & పిచికారీ వాతావరణం',
      'ta-IN': 'நீர்ப்பாசனம் & மருந்து தெளிப்பு நேரம்',
      'ml-IN': 'ജലസേചനവും സ്പ്രേ സമയവും',
      'hi-IN': 'सिंचाई व मौसम छिड़काव समय',
    },
    voiceMessage: {
      'en-IN': 'Check today’s soil moisture irrigation verdict and wind-safe spraying window in BS Vaani.',
      'kn-IN': 'ಬಿಎಸ್ ವಾಣಿಯಲ್ಲಿ ಇಂದಿನ ಮಣ್ಣಿನ ತೇವಾಂಶ ನೀರಾವರಿ ಸಲಹೆ ಮತ್ತು ಸಿಂಪಡಣೆ ಸಮಯ ಪರಿಶೀಲಿಸಿ.',
      'kn-en': 'BS Vaani nalli indina soil moisture irrigation mattu spray window check maadi.',
      'te-IN': 'బిఎస్ వాణిలో నేటి నేల తేమ నీటిపారుదల మరియు పిచికారీ సమయం తనిఖీ చేయండి.',
      'ta-IN': 'பிஎஸ் வாணியில் இன்றைய மண் ஈரப்பதம் மற்றும் மருந்து தெளிப்பு நேரத்தைச் சரிபார்க்கவும்.',
      'ml-IN': 'ബിഎസ് വാണിയിൽ ഇന്നത്തെ മണ്ണിലെ ഈർപ്പവും സ്പ്രേ സമയവും പരിശോധിക്കുക.',
      'hi-IN': 'बीएस वाणी में आज की मिट्टी नमी सिंचाई सलाह और सुरक्षित छिड़काव समय जांचें।',
    },
  },
  {
    roleScope: 'farmer',
    category: 'milk_pour',
    triggerTimeHhmm: '17:30',
    repeatDaily: true,
    title: {
      'en-IN': 'Evening Milk Pour Check',
      'kn-IN': 'ಸಂಜೆ ಹಾಲು ಕರೆಯುವ ಪರಿಶೀಲನೆ',
      'kn-en': 'Evening Milk Pour Check',
      'te-IN': 'సాయంత్రం పాలు నమోదు',
      'ta-IN': 'மாலை பால் பதிவு சரிபார்ப்பு',
      'ml-IN': 'വൈകുന്നേരം പാൽ രേഖപ്പെടുത്തൽ',
      'hi-IN': 'शाम दूध दुहाई जांच',
    },
    voiceMessage: {
      'en-IN': 'Log your evening milk pour, check FAT and SNF slip, and verify any cow withdrawal alerts.',
      'kn-IN': 'ಸಂಜೆಯ ಹಾಲು ದಾಖಲಿಸಿ, ಫ್ಯಾಟ್ ಮತ್ತು ಎಸ್‌ಎನ್‌ಎಫ್ ಸ್ಲಿಪ್ ಪರಿಶೀಲಿಸಿ.',
      'kn-en': 'Sanje milk pour log maadi, FAT mattu SNF slip check maadi.',
      'te-IN': 'సాయంత్రం పాలు నమోదు చేసి ఫ్యాట్ మరియు ఎస్ఎన్ఎఫ్ స్లిప్ తనిఖీ చేయండి.',
      'ta-IN': 'மாலை பாலைப் பதிவு செய்து கொழுப்பு மற்றும் SNF சீட்டைச் சரிபார்க்கவும்.',
      'ml-IN': 'വൈകുന്നേരത്തെ പാൽ രേഖപ്പെടുത്തി ഫാറ്റും എസ്എൻഎഫും പരിശോധിക്കുക.',
      'hi-IN': 'शाम का दूध दर्ज करें, फैट और एसएनएफ पर्ची तथा गाय अलर्ट जांचें।',
    },
  },

  // --- MARKETER (MANDI) ---
  {
    roleScope: 'marketer',
    category: 'mandi_auction',
    triggerTimeHhmm: '06:00',
    repeatDaily: true,
    title: {
      'en-IN': 'APMC Auction & Arrival Bell',
      'kn-IN': 'ಎಪಿಎಂಸಿ ಹರಾಜು & ಆವಕ ಬೆಲ್',
      'kn-en': 'APMC Auction & Arrival Bell',
      'te-IN': 'ఏపీఎంసీ వేలం & రాక బెల్',
      'ta-IN': 'ஏபிஎம்சி ஏலம் & வரத்து மணி',
      'ml-IN': 'എപിഎംസി ലേലവും വരവും',
      'hi-IN': 'एपीएमसी नीलामी व आवक बेल',
    },
    voiceMessage: {
      'en-IN': 'APMC morning auction is starting. Check live nearby mandi rates and break-even auction bids.',
      'kn-IN': 'ಬೆಳಗಿನ ಎಪಿಎಂಸಿ ಹರಾಜು ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ. ಹತ್ತಿರದ ಲೈವ್ ಮಂಡಿ ದರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.',
      'kn-en': 'Beligge APMC auction start aagta ide. Hattirada live mandi rates check maadi.',
      'te-IN': 'ఉదయం ఏపీఎంసీ వేలం ప్రారంభమవుతోంది. సమీప లైవ్ మండీ ధరలు తనిఖీ చేయండి.',
      'ta-IN': 'காலை ஏபிஎம்சி ஏலம் தொடங்குகிறது. அருகிலுள்ள நேரடி சந்தை விலைகளைச் சரிபார்க்கவும்.',
      'ml-IN': 'രാവിലെ എപിഎംസി ലേലം തുടങ്ങുന്നു. സമീപ മാർക്കറ്റ് നിരക്കുകൾ പരിശോധിക്കുക.',
      'hi-IN': 'सुबह की एपीएमसी नीलामी शुरू हो रही है। नजदीकी लाइव मंडी भाव जांचें।',
    },
  },
  {
    roleScope: 'marketer',
    category: 'galla_close',
    triggerTimeHhmm: '11:00',
    repeatDaily: true,
    title: {
      'en-IN': 'Mandi Patti Settlement Check',
      'kn-IN': 'ಮಂಡಿ ಪಟ್ಟಿ ಲೆಕ್ಕ ಪರಿಶೀಲನೆ',
      'kn-en': 'Mandi Patti Settlement Check',
      'te-IN': 'మండీ పట్టీ సెటిల్మెంట్ చెక్',
      'ta-IN': 'மண்டி பட்டி கணக்கு சரிபார்ப்பு',
      'ml-IN': 'മണ്ടി പട്ടി സെറ്റിൽമെന്റ് പരിശോധന',
      'hi-IN': 'मंडी पट्टी हिसाब जांच',
    },
    voiceMessage: {
      'en-IN': 'Audit today’s Mandi Patti deductions, commission percentage, and net farmer settlement.',
      'kn-IN': 'ಇಂದಿನ ಮಂಡಿ ಪಟ್ಟಿ ಕಮಿಷನ್ ಮತ್ತು ನಿವ್ವಳ ಪಾವತಿ ಲೆಕ್ಕವನ್ನು ಪರಿಶೀಲಿಸಿ.',
      'kn-en': 'Indina Mandi Patti commission mattu net settlement audit maadi.',
      'te-IN': 'నేటి మండీ పట్టీ కమిషన్ మరియు నికర చెల్లింపు తనిఖీ చేయండి.',
      'ta-IN': 'இன்றைய மண்டி பட்டி கமிஷன் மற்றும் நிகர தொகையைச் சரிபார்க்கவும்.',
      'ml-IN': 'ഇന്നത്തെ മണ്ടി പട്ടി കമ്മീഷനും ആകെ തുകയും പരിശോധിക്കുക.',
      'hi-IN': 'आज की मंडी पट्टी कटौती, कमीशन प्रतिशत और शुद्ध भुगतान की जांच करें।',
    },
  },
  {
    roleScope: 'marketer',
    category: 'crate_return',
    triggerTimeHhmm: '16:00',
    repeatDaily: true,
    title: {
      'en-IN': 'Ghost Crate Return Follow-up',
      'kn-IN': 'ಖಾಲಿ ಕ್ರೇಟ್ ವಾಪಸ್ ಪರಿಶೀಲನೆ',
      'kn-en': 'Ghost Crate Return Follow-up',
      'te-IN': 'ఖాళీ క్రేట్ వాపసు ఫాలో-అప్',
      'ta-IN': 'காலி கிரேட் திரும்பப் பெறுதல்',
      'ml-IN': 'ഒഴിഞ്ഞ ക്രേറ്റ് തിരിച്ചെടുക്കൽ',
      'hi-IN': 'खाली क्रेट वापसी फॉलो-अप',
    },
    voiceMessage: {
      'en-IN': 'Check unreturned crates and gunny bags and send WhatsApp return reminders to protect your deposit.',
      'kn-IN': 'ವಾಪಸ್ ಬರದ ಕ್ರೇಟ್ ಮತ್ತು ಚೀಲಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ವಾಟ್ಸಾಪ್ ಜ್ಞಾಪನೆ ಕಳುಹಿಸಿ.',
      'kn-en': 'Return aagada crates mattu bags check maadi WhatsApp reminder kalisi.',
      'te-IN': 'తిరిగి రాని క్రేట్లు మరియు బస్తాలు తనిఖీ చేసి వాట్సాప్ రిమైండర్ పంపండి.',
      'ta-IN': 'திரும்ப வராத கிரேட் மற்றும் மூட்டைகளைச் சரிபார்த்து வாட்ஸ்அப் நினைவூட்டல் அனுப்பவும்.',
      'ml-IN': 'തിരികെ ലഭിക്കാത്ത ക്രേറ്റ്, ചാക്ക് എന്നിവയ്ക്ക് വാട്ട്‌സ്ആപ്പ് ഓർമ്മപ്പെടുത്തൽ അയക്കുക.',
      'hi-IN': 'वापस न आए क्रेट और बोरियाँ जांचें तथा जमानत बचाने के लिए व्हाट्सएप रिमाइंडर भेजें।',
    },
  },
  {
    roleScope: 'marketer',
    category: 'order_dispatch',
    triggerTimeHhmm: '19:00',
    repeatDaily: true,
    title: {
      'en-IN': 'Next-Day Tempo & Spoilage Dispatch Check',
      'kn-IN': 'ನಾಳಿನ ಟೆಂಪೋ & ಸಾಗಾಣಿಕೆ ಪರಿಶೀಲನೆ',
      'kn-en': 'Next-Day Tempo Dispatch Check',
      'te-IN': 'రేపటి టెంపో & రవాణా తనిఖీ',
      'ta-IN': 'நாளைய டெம்போ & அனுப்புதல் சரிபார்ப்பு',
      'ml-IN': 'നാളത്തെ ടെമ്പോ & ഗതാഗത പരിശോധന',
      'hi-IN': 'अगले दिन टेम्पो व माल रवानगी जांच',
    },
    voiceMessage: {
      'en-IN': 'Plan tomorrow’s tempo load, check road drive time, and verify village glut radar before harvest.',
      'kn-IN': 'ನಾಳಿನ ಟೆಂಪೋ ಲೋಡ್ ಯೋಜಿಸಿ ಮತ್ತು ಕೊಯ್ಲು ಮುನ್ನ ಮಾರುಕಟ್ಟೆ ಆವಕ ಪರಿಶೀಲಿಸಿ.',
      'kn-en': 'Naalina tempo load plan maadi mattu market glut radar check maadi.',
      'te-IN': 'రేపటి టెంపో లోడ్ ప్లాన్ చేసి మార్కెట్ రాక రద్దీని తనిఖీ చేయండి.',
      'ta-IN': 'நாளைய டெம்போ லோடைத் திட்டமிட்டு சந்தை வரத்து நெரிசலைச் சரிபார்க்கவும்.',
      'ml-IN': 'നാളത്തെ ടെമ്പോ ലോഡ് പ്ലാൻ ചെയ്ത് മാർക്കറ്റ് തിരക്ക് പരിശോധിക്കുക.',
      'hi-IN': 'कल के टेम्पो लोड की योजना बनाएं और कटाई से पहले मंडी आवक जांचें।',
    },
  },

  // --- CUSTOMER ---
  {
    roleScope: 'customer',
    category: 'milkman_log',
    triggerTimeHhmm: '08:00',
    repeatDaily: true,
    title: {
      'en-IN': 'Daily Milkman Passbook Log Check',
      'kn-IN': 'ದೈನಂದಿನ ಹಾಲಿನ ಪಾಸ್‌ಬುಕ್ ದಾಖಲೆ',
      'kn-en': 'Daily Milkman Passbook Check',
      'te-IN': 'రోజువారీ పాల పాస్‌బుక్ నమోదు',
      'ta-IN': 'தினசரி பால் பாஸ்புக் பதிவு',
      'ml-IN': 'പ്രതിദിന പാൽ പാസ്‌ബുക്ക് രേഖപ്പെടുത്തൽ',
      'hi-IN': 'दैनिक दूध पासबुक लॉग जांच',
    },
    voiceMessage: {
      'en-IN': 'Log today’s morning milk delivery or mark skipped in your Customer Hub Milkman Passbook.',
      'kn-IN': 'ನಿಮ್ಮ ಗ್ರಾಹಕ ಹಬ್ ಹಾಲಿನ ಪಾಸ್‌ಬುಕ್‌ನಲ್ಲಿ ಇಂದಿನ ಹಾಲಿನ ಪ್ರಮಾಣ ದಾಖಲಿಸಿ.',
      'kn-en': 'Customer Hub Milkman Passbook nalli indina milk delivery log maadi.',
      'te-IN': 'కస్టమర్ హబ్ పాల పాస్‌బుక్‌లో నేటి పాల డెలివరీని నమోదు చేయండి.',
      'ta-IN': 'வாடிக்கையாளர் மையம் பால் பாஸ்புக்கில் இன்றைய பால் விநியோகத்தைப் பதிவு செய்யவும்.',
      'ml-IN': 'കസ്റ്റമർ ഹബ് പാൽ പാസ്‌ബുക്കിൽ ഇന്നത്തെ പാൽ അളവ് രേഖപ്പെടുത്തുക.',
      'hi-IN': 'कस्टमर हब दूध पासबुक में आज के दूध की मात्रा दर्ज करें या स्किप मार्क करें।',
    },
  },
  {
    roleScope: 'customer',
    category: 'kitchen_cook',
    triggerTimeHhmm: '16:30',
    repeatDaily: true,
    title: {
      'en-IN': 'Kitchen-Guard Cook-Today Alert',
      'kn-IN': 'ಅಡುಗೆಮನೆ ರಕ್ಷಣೆ — ಇಂದೇ ಅಡುಗೆ ಎಚ್ಚರಿಕೆ',
      'kn-en': 'Kitchen-Guard Cook-Today Alert',
      'te-IN': 'కిచెన్ గార్డ్ — నేడే వండవలసినవి',
      'ta-IN': 'சமையலறை பாதுகாப்பு — இன்றே சமைக்கவும்',
      'ml-IN': 'കിച്ചൺ ഗാർഡ് — ഇന്ന് പാകം ചെയ്യേണ്ടവ',
      'hi-IN': 'किचन गार्ड — आज ही पकाएं अलर्ट',
    },
    voiceMessage: {
      'en-IN': 'Check Kitchen-Guard for vegetables that should be cooked today so zero food goes to waste.',
      'kn-IN': 'ಆಹಾರ ವ್ಯರ್ಥವಾಗದಂತೆ ಇಂದೇ ಅಡುಗೆ ಮಾಡಬೇಕಾದ ತರಕಾರಿಗಳನ್ನು ಅಡುಗೆಮನೆ ರಕ್ಷಣೆಯಲ್ಲಿ ನೋಡಿ.',
      'kn-en': 'Food waste aagadante inde cook maadabekada tarkari Kitchen-Guard nalli nodi.',
      'te-IN': 'ఆహారం వృథా కాకుండా నేడే వండవలసిన కూరగాయలను కిచెన్ గార్డ్‌లో చూడండి.',
      'ta-IN': 'உணவு வீணாகாமல் இன்றே சமைக்க வேண்டிய காய்கறிகளை சமையலறை பாதுகாப்பில் பார்க்கவும்.',
      'ml-IN': 'ഭക്ഷണം പാഴാകാതിരിക്കാൻ ഇന്ന് പാകം ചെയ്യേണ്ട പച്ചക്കറികൾ കിച്ചൺ ഗാർഡിൽ കാണുക.',
      'hi-IN': 'भोजन बर्बाद न हो, इसलिए आज पकाने वाली सब्जियाँ किचन गार्ड में जांचें।',
    },
  },
  {
    roleScope: 'customer',
    category: 'order_dispatch',
    triggerTimeHhmm: '18:00',
    repeatDaily: true,
    title: {
      'en-IN': 'Market BS-ORDER List Check',
      'kn-IN': 'ಮಾರುಕಟ್ಟೆ BS-ORDER ಪಟ್ಟಿ ಪರಿಶೀಲನೆ',
      'kn-en': 'Market BS-ORDER List Check',
      'te-IN': 'మార్కెట్ BS-ORDER జాబితా తనిఖీ',
      'ta-IN': 'சந்தை BS-ORDER பட்டியல் சரிபார்ப்பு',
      'ml-IN': 'മാർക്കറ്റ് BS-ORDER ലിസ്റ്റ് പരിശോധന',
      'hi-IN': 'बाज़ार BS-ORDER लिस्ट जांच',
    },
    voiceMessage: {
      'en-IN': 'Check Fair-Price Radar and send your BS-ORDER shopping slip to your local shop on WhatsApp.',
      'kn-IN': 'ನ್ಯಾಯ ದರ ರೇಡಾರ್ ನೋಡಿ ನಿಮ್ಮ ಅಂಗಡಿಗೆ ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ BS-ORDER ಪಟ್ಟಿ ಕಳುಹಿಸಿ.',
      'kn-en': 'Fair-Price Radar nodi nimma shop ge WhatsApp nalli BS-ORDER slip kalisi.',
      'te-IN': 'సరైన ధర రాడార్ చూసి మీ షాప్‌కు వాట్సాప్‌లో BS-ORDER జాబితా పంపండి.',
      'ta-IN': 'நியாய விலை ரேடாரைப் பார்த்து உங்கள் கடைக்கு வாட்ஸ்அப்பில் BS-ORDER பட்டியலை அனுப்பவும்.',
      'ml-IN': 'ന്യായവില റഡാർ നോക്കി നിങ്ങളുടെ കടയിലേക്ക് വാട്ട്‌സ്ആപ്പിൽ BS-ORDER അയക്കുക.',
      'hi-IN': 'फेयर-प्राइस रडार देखें और अपनी दुकान को व्हाट्सएप पर BS-ORDER लिस्ट भेजें।',
    },
  },
];

export function vaaniRoleToAlarmRole(role: VaaniRole): Exclude<SmartAlarmRoleScope, 'all'> {
  if (role === 'retail') return 'retailer';
  if (role === 'market') return 'marketer';
  if (role === 'wholesaler') return 'wholesaler';
  if (role === 'customer') return 'customer';
  return 'farmer';
}

export interface DynamicSuggestedAlarm {
  key: string;
  roleScope: SmartAlarmRoleScope;
  category: SmartAlarmCategory;
  title: string;
  voiceMessage: string;
  triggerTimeHhmm: string;
  triggerDate: string;
  linkedEntityType: string;
  linkedEntityId: string;
}

export async function buildDynamicAlarmSuggestions(
  db: SQLite.SQLiteDatabase | null,
  ownerId: string | null,
  workspaceId: string,
  lang: VaaniLang
): Promise<DynamicSuggestedAlarm[]> {
  if (!db) return [];
  const today = todayDateString();
  const suggestions: DynamicSuggestedAlarm[] = [];

  const [cows, sprays] = await Promise.all([
    listDairyCows(db, ownerId, workspaceId).catch(() => []),
    listSprayLogs(db, workspaceId).catch(() => []),
  ]);

  const withdrawalLabel: Record<VaaniLang, string> = {
    'en-IN': 'PHI / Withdrawal',
    'kn-IN': 'ಹಾಲು ತಡೆ ಅವಧಿ',
    'kn-en': 'Haalu Withdrawal',
    'te-IN': 'పాల విత్‌డ్రాయల్',
    'ta-IN': 'பால் தடுப்பு காலம்',
    'ml-IN': 'പാൽ വിത്ത്‌ഡ്രോവൽ',
    'hi-IN': 'दूध रोक अवधि',
  };
  const calvingLabel: Record<VaaniLang, string> = {
    'en-IN': 'Calving',
    'kn-IN': 'ಹೆರಿಗೆ ದಿನಾಂಕ',
    'kn-en': 'Herige Dinanka',
    'te-IN': 'ప్రసవ తేదీ',
    'ta-IN': 'கன்று ஈனும் தேதி',
    'ml-IN': 'പ്രസവ തീയതി',
    'hi-IN': 'ब्याने की तारीख',
  };
  const safeHarvestLabel: Record<VaaniLang, string> = {
    'en-IN': 'Safe-Harvest',
    'kn-IN': 'ಸೇಫ್-ಹಾರ್ವೆಸ್ಟ್',
    'kn-en': 'Safe-Harvest',
    'te-IN': 'సేఫ్-హార్వెస్ట్',
    'ta-IN': 'பாதுகாப்பான அறுவடை',
    'ml-IN': 'സുരക്ഷിത വിളവെടുപ്പ്',
    'hi-IN': 'सुरक्षित कटाई',
  };

  for (const cow of cows) {
    if (cow.withdrawalUntilDate && cow.withdrawalUntilDate >= today) {
      const wdVoice: Record<VaaniLang, string> = {
        'en-IN': `${cow.name} antibiotic milk withdrawal ends on ${cow.withdrawalUntilDate}.`,
        'kn-IN': `${cow.name} ಹಸುವಿನ ಔಷಧಿ ತಡೆ ಅವಧಿ ${cow.withdrawalUntilDate} ರಂದು ಮುಗಿಯುತ್ತದೆ.`,
        'kn-en': `${cow.name} hasuvina oushadhi withdrawal ${cow.withdrawalUntilDate} randa mugiyuttade.`,
        'te-IN': `${cow.name} ఆవు యాంటీబయోటిక్ పాల విత్‌డ్రాయల్ ${cow.withdrawalUntilDate} నాడు ముగుస్తుంది.`,
        'ta-IN': `${cow.name} பசுவின் மருந்து பால் தடுப்பு காலம் ${cow.withdrawalUntilDate} அன்று முடிகிறது.`,
        'ml-IN': `${cow.name} പശുവിന്റെ മരുന്ന് പാൽ വിത്ത്‌ഡ്രോവൽ ${cow.withdrawalUntilDate} ന് അവസാനിക്കും.`,
        'hi-IN': `${cow.name} गाय की दवा रोक अवधि ${cow.withdrawalUntilDate} को समाप्त हो रही है।`,
      };
      suggestions.push({
        key: `withdrawal-${cow.id}`,
        roleScope: 'farmer',
        category: 'cow_care',
        title: `${cow.name} · ${withdrawalLabel[lang]} (${cow.withdrawalUntilDate})`,
        voiceMessage: wdVoice[lang] || wdVoice['en-IN'],
        triggerTimeHhmm: '06:00',
        triggerDate: cow.withdrawalUntilDate,
        linkedEntityType: 'dairy_cow',
        linkedEntityId: cow.id,
      });
    }
    if (cow.calvingDate && cow.calvingDate >= today) {
      const calvVoice: Record<VaaniLang, string> = {
        'en-IN': `${cow.name} expected calving date is ${cow.calvingDate}. Prepare colostrum care.`,
        'kn-IN': `${cow.name} ಹಸುವಿನ ಹೆರಿಗೆ ದಿನಾಂಕ ${cow.calvingDate} ಹತ್ತಿರದಲ್ಲಿದೆ. ಗಿಣ್ಣದ ಹಾಲಿನ ಸಿದ್ಧತೆ ಮಾಡಿ.`,
        'kn-en': `${cow.name} hasuvina herige dinanka ${cow.calvingDate} hattiradallide. Colostrum care siddhate maadi.`,
        'te-IN': `${cow.name} ఆవు ప్రసవ తేదీ ${cow.calvingDate} దగ్గరలో ఉంది. జున్నుపాలు జాగ్రత్తలు సిద్ధం చేయండి.`,
        'ta-IN': `${cow.name} பசு கன்று ஈனும் தேதி ${cow.calvingDate}. சீம்பால் பராமரிப்பை தயார் செய்யவும்.`,
        'ml-IN': `${cow.name} പശുവിന്റെ പ്രസവ തീയതി ${cow.calvingDate} ആണ്. കന്നിപ്പാൽ പരിചരണം തയ്യാറാക്കുക.`,
        'hi-IN': `${cow.name} गाय के ब्याने की संभावित तारीख ${cow.calvingDate} है। खीस व देखभाल की तैयारी रखें।`,
      };
      suggestions.push({
        key: `calving-${cow.id}`,
        roleScope: 'farmer',
        category: 'cow_care',
        title: `${cow.name} · ${calvingLabel[lang]} (${cow.calvingDate})`,
        voiceMessage: calvVoice[lang] || calvVoice['en-IN'],
        triggerTimeHhmm: '06:30',
        triggerDate: cow.calvingDate,
        linkedEntityType: 'dairy_cow',
        linkedEntityId: cow.id,
      });
    }
  }

  for (const spray of sprays) {
    if (spray.safeHarvestDate && spray.safeHarvestDate >= today) {
      const phiVoice: Record<VaaniLang, string> = {
        'en-IN': `${spray.cropName} Safe-Harvest PHI clearance completes on ${spray.safeHarvestDate}.`,
        'kn-IN': `${spray.cropName} ಬೆಳೆಯ ಸೇಫ್-ಹಾರ್ವೆಸ್ಟ್ PHI ಅವಧಿ ${spray.safeHarvestDate} ರಂದು ಪೂರ್ಣಗೊಳ್ಳುತ್ತದೆ.`,
        'kn-en': `${spray.cropName} beleya Safe-Harvest PHI ${spray.safeHarvestDate} randa mugiyuttade.`,
        'te-IN': `${spray.cropName} పంట సేఫ్-హార్వెస్ట్ PHI వ్యవధి ${spray.safeHarvestDate} నాడు పూర్తవుతుంది.`,
        'ta-IN': `${spray.cropName} பயிரின் பாதுகாப்பான அறுவடை PHI காலம் ${spray.safeHarvestDate} அன்று முடிகிறது.`,
        'ml-IN': `${spray.cropName} വിളയുടെ സുരക്ഷിത വിളവെടുപ്പ് PHI കാലാവധി ${spray.safeHarvestDate} ന് പൂർത്തിയാകും.`,
        'hi-IN': `${spray.cropName} फसल की सुरक्षित कटाई PHI अवधि ${spray.safeHarvestDate} को पूरी हो रही है।`,
      };
      suggestions.push({
        key: `phi-${spray.id}`,
        roleScope: 'farmer',
        category: 'phi_harvest',
        title: `${spray.cropName} · ${safeHarvestLabel[lang]} (${spray.safeHarvestDate})`,
        voiceMessage: phiVoice[lang] || phiVoice['en-IN'],
        triggerTimeHhmm: '07:00',
        triggerDate: spray.safeHarvestDate,
        linkedEntityType: 'spray_log',
        linkedEntityId: spray.id,
      });
    }
  }

  return suggestions.slice(0, 8);
}

export async function saveAndScheduleSmartAlarm(
  db: SQLite.SQLiteDatabase,
  input: {
    id?: string;
    roleScope: SmartAlarmRoleScope;
    category: SmartAlarmCategory;
    title: string;
    voiceMessage?: string;
    triggerTimeHhmm: string;
    triggerDate?: string | null;
    repeatDaily?: boolean;
    enabled?: boolean;
    ringtoneId?: AlarmRingtoneId;
    linkedEntityType?: string | null;
    linkedEntityId?: string | null;
  },
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<SmartAlarmRecord> {
  const effectiveRingtone = input.ringtoneId
    ? normalizeAlarmRingtoneId(input.ringtoneId)
    : await loadDefaultAlarmRingtone();
  const saved = await saveSmartAlarm(
    db,
    { ...input, ringtoneId: effectiveRingtone },
    ownerId,
    workspaceId
  );
  if (!saved.enabled) {
    if (saved.notificationId) {
      await cancelSmartAlarmNotification(saved.notificationId);
    }
    return saved;
  }
  const notifId = await scheduleSmartAlarmNotification({
    alarmId: saved.id,
    title: saved.title,
    body: saved.voiceMessage || saved.title,
    triggerTimeHhmm: saved.triggerTimeHhmm,
    triggerDate: saved.triggerDate,
    repeatDaily: saved.repeatDaily,
    ringtoneId: saved.ringtoneId,
    previousNotificationId: saved.notificationId,
  });
  if (notifId && notifId !== saved.notificationId) {
    const updated = await toggleSmartAlarm(db, saved.id, true, notifId, workspaceId);
    if (updated) return updated;
  }
  return saved;
}

export async function toggleAndSyncSmartAlarm(
  db: SQLite.SQLiteDatabase,
  alarm: SmartAlarmRecord,
  nextEnabled: boolean,
  workspaceId: string = 'default'
): Promise<SmartAlarmRecord | null> {
  if (!nextEnabled) {
    await cancelSmartAlarmNotification(alarm.notificationId);
    return toggleSmartAlarm(db, alarm.id, false, null, workspaceId);
  }
  const notifId = await scheduleSmartAlarmNotification({
    alarmId: alarm.id,
    title: alarm.title,
    body: alarm.voiceMessage || alarm.title,
    triggerTimeHhmm: alarm.triggerTimeHhmm,
    triggerDate: alarm.triggerDate,
    repeatDaily: alarm.repeatDaily,
    ringtoneId: alarm.ringtoneId,
    previousNotificationId: alarm.notificationId,
  });
  return toggleSmartAlarm(db, alarm.id, true, notifId, workspaceId);
}

export async function updateAlarmRingtoneAndReschedule(
  db: SQLite.SQLiteDatabase,
  alarm: SmartAlarmRecord,
  ringtoneId: AlarmRingtoneId,
  workspaceId: string = 'default'
): Promise<SmartAlarmRecord | null> {
  const safeTone = normalizeAlarmRingtoneId(ringtoneId);
  let nextNotifId: string | null = alarm.notificationId;
  if (alarm.enabled) {
    nextNotifId = await scheduleSmartAlarmNotification({
      alarmId: alarm.id,
      title: alarm.title,
      body: alarm.voiceMessage || alarm.title,
      triggerTimeHhmm: alarm.triggerTimeHhmm,
      triggerDate: alarm.triggerDate,
      repeatDaily: alarm.repeatDaily,
      ringtoneId: safeTone,
      previousNotificationId: alarm.notificationId,
    });
  }
  return updateSmartAlarmRingtone(db, alarm.id, safeTone, nextNotifId, workspaceId);
}

export async function deleteAndCancelSmartAlarm(
  db: SQLite.SQLiteDatabase,
  alarm: SmartAlarmRecord,
  workspaceId: string = 'default'
): Promise<void> {
  await cancelSmartAlarmNotification(alarm.notificationId);
  await deleteSmartAlarm(db, alarm.id, workspaceId);
}

export async function activateRolePresetPack(
  db: SQLite.SQLiteDatabase,
  roleScope: Exclude<SmartAlarmRoleScope, 'all'>,
  lang: VaaniLang,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<SmartAlarmRecord[]> {
  const existing = await listSmartAlarms(db, workspaceId);
  const presets = SMART_ALARM_ROLE_PRESETS.filter((p) => p.roleScope === roleScope);
  const created: SmartAlarmRecord[] = [];

  for (const preset of presets) {
    const dup = existing.find(
      (e) =>
        e.roleScope === preset.roleScope &&
        e.category === preset.category &&
        e.triggerTimeHhmm === preset.triggerTimeHhmm
    );
    if (dup) {
      if (!dup.enabled) {
        const synced = await toggleAndSyncSmartAlarm(db, dup, true, workspaceId);
        if (synced) created.push(synced);
      } else {
        created.push(dup);
      }
      continue;
    }
    const saved = await saveAndScheduleSmartAlarm(
      db,
      {
        roleScope: preset.roleScope,
        category: preset.category,
        title: preset.title[lang] || preset.title['en-IN'],
        voiceMessage: preset.voiceMessage[lang] || preset.voiceMessage['en-IN'],
        triggerTimeHhmm: preset.triggerTimeHhmm,
        repeatDaily: preset.repeatDaily,
        enabled: true,
      },
      ownerId,
      workspaceId
    );
    created.push(saved);
  }
  return created;
}

// ============================================================================
// VOICE ALARM PARSER (ALL 7 LANGUAGES)
// ============================================================================

export function parseVoiceAlarmCommand(
  rawText: string,
  activeRole: VaaniRole,
  lang: VaaniLang
): SuggestedSmartAlarm | null {
  const clean = normalizeIndicDigits((rawText || '').trim());
  if (!clean) return null;

  // Parse time: "9 PM", "6:30 AM", "21:00", "ಬೆಳಿಗ್ಗೆ 6 ಗಂಟೆ", "सुबह 6 बजे", "शाम 7:30"
  let hour: number | null = null;
  let minute = 0;

  const hhmmMatch = /(\d{1,2})\s*[:.]\s*(\d{2})\s*(am|pm|a\.m\.|p\.m\.)?/i.exec(clean);
  const simpleHourMatch = /(\d{1,2})\s*(am|pm|a\.m\.|p\.m\.|o'clock|ಗಂಟೆ(?:ಗೆ)?|గంట(?:లకు)?|மணி(?:க்கு)?|മണി(?:ക്ക്)?|बजे)/i.exec(
    clean
  );

  const isMorningWord =
    /\b(?:morning|beligge|subah|savere)\b|ಬೆಳಿಗ್ಗೆ|ఉదయం|காலை|രാവിലെ|सुबह/i.test(clean);
  const isEveningWord =
    /\b(?:evening|night|pm|sanje|ratri|shaam)\b|ಸಂಜೆ|ರಾತ್ರಿ|సాయంత్రం|రాత్రి|மாலை|இரவு|വൈകുന്നേരം|രാത്രി|शाम|रात/i.test(
      clean
    );

  if (hhmmMatch) {
    hour = Number(hhmmMatch[1]);
    minute = Number(hhmmMatch[2]);
    const meridiem = (hhmmMatch[3] || '').toLowerCase();
    if (meridiem.startsWith('p') && hour < 12) hour += 12;
    else if (meridiem.startsWith('a') && hour === 12) hour = 0;
    else if (!meridiem && isEveningWord && hour >= 1 && hour <= 11) hour += 12;
  } else if (simpleHourMatch) {
    hour = Number(simpleHourMatch[1]);
    const unitOrMer = (simpleHourMatch[2] || '').toLowerCase();
    if (unitOrMer.startsWith('p') && hour < 12) hour += 12;
    else if (unitOrMer.startsWith('a') && hour === 12) hour = 0;
    else if (isEveningWord && hour >= 1 && hour <= 11) hour += 12;
    else if (isMorningWord && hour === 12) hour = 0;
  }

  if (hour === null || !Number.isFinite(hour) || hour < 0 || hour > 23) {
    return null;
  }

  const triggerTimeHhmm = normalizeHhmm(`${hour}:${String(minute).padStart(2, '0')}`);
  const repeatDaily =
    !/\b(?:once|tomorrow\s+only|one\s+time)\b|ನಾಳೆ\s*ಮಾತ್ರ|రేపు\s*మాత్రమే|நாளை\s*மட்டும்|നാളെ\s*മാത്രം|सिर्फ\s*कल/i.test(
      clean
    );

  const lower = clean.toLowerCase();
  let category: SmartAlarmCategory = 'custom';
  if (/galla|cash\s+tally|ಗಲ್ಲಾ|గల్లా|கல்லா|ഗല്ല|गल्ला/i.test(lower)) category = 'galla_close';
  else if (/khata|udhaar|udhar|ಖಾತಾ|ఖాతా|கணக்கு|ഖാത|खाता|उधार/i.test(lower)) category = 'khata_followup';
  else if (/gate\s*check|po\b|supplier|ಪೂರೈಕೆ|ಸಪ್ಲೈಯರ್|సప్లయర్|சப்ளையர்|സപ്ലയർ|सप्लायर/i.test(lower))
    category = 'po_gatecheck';
  else if (/restock|ರೀಸ್ಟಾಕ್|రీస్టాక్|ரீஸ்டாக்|റീസ്റ്റോക്ക്|रीस्टॉक/i.test(lower)) category = 'restock';
  else if (/mandi|auction|ಹರಾಜು|ಮಂಡಿ|వేలం|ஏலம்|ലേലം|नीलामी|मंडी/i.test(lower))
    category = 'mandi_auction';
  else if (/crate|ಕ್ರೇಟ್|క్రేట్|கிரேட்|ക്രേറ്റ്|क्रेट/i.test(lower)) category = 'crate_return';
  else if (/milkman|passbook|ಪಾಸ್‌ಬುಕ್|పాస్‌బుక్|பாஸ்புக்|പാസ്‌ബുക്ക്|पासबुक/i.test(lower))
    category = 'milkman_log';
  else if (/milk|dairy|ಹಾಲು|పాలు|பால்|പാൽ|दूध/i.test(lower)) category = 'milk_pour';
  else if (/kitchen|cook|ಅಡುಗೆ|కిచెన్|சமையல்|കിച്ചൺ|किचन/i.test(lower)) category = 'kitchen_cook';
  else if (/spray|irrigat|phi|ಸಿಂಪಡಣೆ|ನೀರಾವರಿ|పిచికారీ|தெளிப்பு|സ്പ്രേ|छिड़काव|सिंचाई/i.test(lower))
    category = 'phi_harvest';

  const presetMatch = SMART_ALARM_ROLE_PRESETS.find((p) => p.category === category);
  const title = presetMatch
    ? presetMatch.title[lang] || presetMatch.title['en-IN']
    : clean
        .replace(
          /\b(?:set|create|add|remind\s+me|reminder|alarm|daily|every\s*day|at|for|in|am|pm)\b|ಅಲಾರಂ\s*(?:ಇಡು|ಸೆಟ್\s*ಮಾಡಿ)|జ్ఞాపిక|அலாரம்|അലാറം|अलार्म\s*(?:लगाओ|सेट\s*करें)/gi,
          ' '
        )
        .replace(/\d{1,2}(?::\d{2})?/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || getDailyPulseUiStrings(lang).alarmsBtn;

  const voiceMessage = presetMatch
    ? presetMatch.voiceMessage[lang] || presetMatch.voiceMessage['en-IN']
    : `${title} (${triggerTimeHhmm})`;

  return {
    roleScope: vaaniRoleToAlarmRole(activeRole),
    category,
    title,
    voiceMessage,
    triggerTimeHhmm,
    repeatDaily,
  };
}

// ============================================================================
// WEB FOREGROUND 30-SECOND SMART ALARM WATCHER
// ============================================================================

export function startWebSmartAlarmWatcher(params: {
  getAlarms: () => SmartAlarmRecord[];
  onTrigger: (alarm: SmartAlarmRecord) => void;
}): () => void {
  if (Platform.OS !== 'web') {
    return () => {};
  }
  const firedMinuteKeys = new Set<string>();

  const checkNow = () => {
    const now = new Date();
    const ymd = todayDateString();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
      2,
      '0'
    )}`;
    const alarms = params.getAlarms();
    for (const alarm of alarms) {
      if (!alarm.enabled) continue;
      if (alarm.triggerTimeHhmm !== hhmm) continue;
      if (!alarm.repeatDaily && alarm.triggerDate && alarm.triggerDate !== ymd) continue;
      const fireKey = `${alarm.id}::${ymd}::${hhmm}`;
      if (firedMinuteKeys.has(fireKey)) continue;
      firedMinuteKeys.add(fireKey);

      // Fire native Browser Notification if permitted
      try {
        if (typeof window !== 'undefined' && 'Notification' in window) {
          const NotifCtor = (
            window as unknown as {
              Notification?: {
                permission?: string;
                new (title: string, opts?: { body?: string }): unknown;
              };
            }
          ).Notification;
          if (NotifCtor && NotifCtor.permission === 'granted') {
            new NotifCtor(alarm.title, { body: alarm.voiceMessage || alarm.title });
          }
        }
      } catch {
        // Non-fatal
      }

      params.onTrigger(alarm);
      break;
    }
  };

  const timer = setInterval(checkNow, 30_000);
  return () => clearInterval(timer);
}

// ============================================================================
// BS VAANI VOICE ROUTING FOR SMART ALARMS
// ============================================================================

const SMART_ALARM_RE =
  /\b(?:set\s+(?:an?\s+)?(?:galla|khata|milk|mandi|crate|kitchen|po|restock|smart|daily)?\s*alarm|open\s+(?:my\s+)?(?:smart\s+)?alarms?|my\s+alarms?|smart\s+alarms?|remind\s+me\s+at\s+\d+|alarm\s+at\s+\d+)\b|ಅಲಾರಂ|అలారం|அலாரம்|അലാറം|अलार्म/i;

export function hasSmartAlarmSignal(normalized: string, raw: string): boolean {
  return SMART_ALARM_RE.test(`${normalized} ${raw.toLowerCase()}`);
}

export async function handleSmartAlarmVaaniQuery(
  rawQuery: string,
  lang: VaaniLang,
  activeRole: VaaniRole,
  ledgerContext?: VaaniLedgerContext
): Promise<VaaniReply> {
  const ui = getDailyPulseUiStrings(lang);
  const parsed = parseVoiceAlarmCommand(rawQuery, activeRole, lang);

  if (parsed) {
    const repeatLabel = parsed.repeatDaily ? ui.dailyBadge : ui.oneShotBadge;
    const text = `${ui.confirmAlarmCardTitle}\n• ${parsed.title}\n• ${parsed.triggerTimeHhmm} (${repeatLabel})`;
    return {
      intent: 'smart_alarm',
      text,
      spokenText: `${ui.confirmAlarmCardTitle}. ${parsed.title}, ${parsed.triggerTimeHhmm}, ${repeatLabel}.`,
      sources: [],
      trustBadge: 'local_ledger',
      suggestedSmartAlarm: parsed,
      expectsFollowUp: true,
    };
  }

  const db = ledgerContext?.db ?? null;
  const workspaceId = ledgerContext?.workspaceId ?? 'default';
  const existing = db ? await listSmartAlarms(db, workspaceId).catch(() => []) : [];
  const activeCount = existing.filter((a) => a.enabled).length;

  return {
    intent: 'smart_alarm',
    text: `${ui.alarmsModalTitle} (${activeCount})`,
    spokenText: `${ui.alarmsModalTitle}. ${activeCount}.`,
    sources: [],
    trustBadge: 'local_ledger',
    openSmartAlarms: true,
  };
}
