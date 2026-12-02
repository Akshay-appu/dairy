import { Language } from './copy';

// Stored DB values are always the English key (e.g. 'acres', 'kharif') so
// data stays language-independent; only the displayed label is translated.

export type AreaUnit = 'acres' | 'hectares' | 'guntas';
export const areaUnits: AreaUnit[] = ['acres', 'hectares', 'guntas'];
export const areaUnitLabels: Record<Language, Record<AreaUnit, string>> = {
  en: { acres: 'Acres', hectares: 'Hectares', guntas: 'Guntas' },
  kn: { acres: 'ಎಕರೆ', hectares: 'ಹೆಕ್ಟೇರ್', guntas: 'ಗುಂಟೆ' },
  te: { acres: 'ఎకరాలు', hectares: 'హెక్టార్లు', guntas: 'గుంటలు' },
  ta: { acres: 'ஏக்கர்', hectares: 'ஹெக்டேர்', guntas: 'குண்டா' },
  ml: { acres: 'ഏക്കർ', hectares: 'ഹെക്ടർ', guntas: 'സെന്റ് / ഗുണ്ട' },
  hi: { acres: 'एकड़', hectares: 'हेक्टेयर', guntas: 'गुंटा' },
};

export type QuantityUnit = 'kg' | 'quintal' | 'tonnes' | 'bags';
export const quantityUnits: QuantityUnit[] = ['kg', 'quintal', 'tonnes', 'bags'];
export const quantityUnitLabels: Record<Language, Record<QuantityUnit, string>> = {
  en: { kg: 'Kg', quintal: 'Quintal', tonnes: 'Tonnes', bags: 'Bags' },
  kn: { kg: 'ಕೆ.ಜಿ.', quintal: 'ಕ್ವಿಂಟಲ್', tonnes: 'ಟನ್', bags: 'ಚೀಲ' },
  te: { kg: 'కిలో', quintal: 'క్వింటాల్', tonnes: 'టన్నులు', bags: 'సంచులు' },
  ta: { kg: 'கிலோ', quintal: 'குவிண்டால்', tonnes: 'டன்', bags: 'மூட்டை' },
  ml: { kg: 'കിലോ', quintal: 'ക്വിന്റൽ', tonnes: 'ടൺ', bags: 'ചാക്ക്' },
  hi: { kg: 'किलो', quintal: 'क्विंटल', tonnes: 'टन', bags: 'बोरी' },
};

export type Season = 'kharif' | 'rabi' | 'zaid' | 'perennial';
export const seasons: Season[] = ['kharif', 'rabi', 'zaid', 'perennial'];
export const seasonLabels: Record<Language, Record<Season, string>> = {
  en: { kharif: 'Kharif', rabi: 'Rabi', zaid: 'Zaid', perennial: 'Perennial' },
  kn: { kharif: 'ಮುಂಗಾರು', rabi: 'ಹಿಂಗಾರು', zaid: 'ಬೇಸಿಗೆ', perennial: 'ವರ್ಷಪೂರ್ತಿ' },
  te: { kharif: 'ఖరీఫ్', rabi: 'రబీ', zaid: 'వేసవి', perennial: 'సంవత్సరం పొడవునా' },
  ta: { kharif: 'காரீஃப்', rabi: 'ரபி', zaid: 'கோடை', perennial: 'ஆண்டு முழுவதும்' },
  ml: { kharif: 'ഖരീഫ്', rabi: 'റബി', zaid: 'വേനൽ', perennial: 'വർഷം മുഴുവൻ' },
  hi: { kharif: 'खरीफ', rabi: 'रबी', zaid: 'जायद', perennial: 'बारहमासी' },
};

export type ExpenseCategory = 'seeds' | 'fertilizer' | 'pesticide' | 'labour' | 'equipment' | 'irrigation' | 'other';
export const expenseCategories: ExpenseCategory[] = ['seeds', 'fertilizer', 'pesticide', 'labour', 'equipment', 'irrigation', 'other'];
export const expenseCategoryLabels: Record<Language, Record<ExpenseCategory, string>> = {
  en: { seeds: 'Seeds', fertilizer: 'Fertilizer', pesticide: 'Pesticide', labour: 'Labour', equipment: 'Equipment', irrigation: 'Irrigation', other: 'Other' },
  kn: { seeds: 'ಬೀಜಗಳು', fertilizer: 'ಗೊಬ್ಬರ', pesticide: 'ಕೀಟನಾಶಕ', labour: 'ಕೂಲಿ', equipment: 'ಉಪಕರಣ', irrigation: 'ನೀರಾವರಿ', other: 'ಇತರೆ' },
  te: { seeds: 'విత్తనాలు', fertilizer: 'ఎరువులు', pesticide: 'పురుగుమందు', labour: 'కూలి', equipment: 'పరికరాలు', irrigation: 'నీటిపారుదల', other: 'ఇతరాలు' },
  ta: { seeds: 'விதைகள்', fertilizer: 'உரம்', pesticide: 'பூச்சிக்கொல்லி', labour: 'கூலி', equipment: 'கருவிகள்', irrigation: 'நீர்ப்பாசனம்', other: 'மற்றவை' },
  ml: { seeds: 'വിത്തുകൾ', fertilizer: 'വളം', pesticide: 'കീടനാശിനി', labour: 'കൂലി', equipment: 'ഉപകരണങ്ങൾ', irrigation: 'ജലസേചനം', other: 'മറ്റുള്ളവ' },
  hi: { seeds: 'बीज', fertilizer: 'खाद', pesticide: 'कीटनाशक', labour: 'मज़दूरी', equipment: 'उपकरण', irrigation: 'सिंचाई', other: 'अन्य' },
};

export type IncomeCategory = 'produceSale' | 'subsidy' | 'other';
export const incomeCategories: IncomeCategory[] = ['produceSale', 'subsidy', 'other'];
export const incomeCategoryLabels: Record<Language, Record<IncomeCategory, string>> = {
  en: { produceSale: 'Produce sale', subsidy: 'Subsidy', other: 'Other' },
  kn: { produceSale: 'ಬೆಳೆ ಮಾರಾಟ', subsidy: 'ಸಹಾಯಧನ', other: 'ಇತರೆ' },
  te: { produceSale: 'పంట అమ్మకం', subsidy: 'సబ్సిడీ', other: 'ఇతరాలు' },
  ta: { produceSale: 'விளைபொருள் விற்பனை', subsidy: 'மானியம்', other: 'மற்றவை' },
  ml: { produceSale: 'വിള വിൽപ്പന', subsidy: 'സബ്സിഡി', other: 'മറ്റുള്ളവ' },
  hi: { produceSale: 'उपज बिक्री', subsidy: 'सब्सिडी', other: 'अन्य' },
};

export type MarketUnit = 'box' | 'crate' | 'bag' | 'kg' | 'quintal' | 'bundle';
export const marketUnits: MarketUnit[] = ['box', 'crate', 'bag', 'kg', 'quintal', 'bundle'];
export const marketUnitLabels: Record<Language, Record<MarketUnit, string>> = {
  en: { box: 'Box', crate: 'Crate', bag: 'Bag', kg: 'Kg', quintal: 'Quintal', bundle: 'Bundle' },
  kn: { box: 'ಬಾಕ್ಸ್', crate: 'ಕ್ರೇಟ್', bag: 'ಚೀಲ', kg: 'ಕೆ.ಜಿ.', quintal: 'ಕ್ವಿಂಟಲ್', bundle: 'ಕಟ್ಟು' },
  te: { box: 'బాక్స్', crate: 'క్రేట్', bag: 'సంచి', kg: 'కిలో', quintal: 'క్వింటాల్', bundle: 'కట్ట' },
  ta: { box: 'பெட்டி', crate: 'கிரேட்', bag: 'மூட்டை', kg: 'கிலோ', quintal: 'குவிண்டால்', bundle: 'கட்டு' },
  ml: { box: 'ബോക്സ്', crate: 'ക്രേറ്റ്', bag: 'ചാക്ക്', kg: 'കിലോ', quintal: 'ക്വിന്റൽ', bundle: 'കെട്ട്' },
  hi: { box: 'बॉक्स', crate: 'क्रेट', bag: 'बोरी', kg: 'किलो', quintal: 'क्विंटल', bundle: 'गट्ठर' },
};

export type MarketPaymentStatus = 'cash' | 'upi' | 'pending';
export const marketPaymentStatuses: MarketPaymentStatus[] = ['cash', 'upi', 'pending'];
export const marketPaymentStatusLabels: Record<Language, Record<MarketPaymentStatus, string>> = {
  en: { cash: 'Cash', upi: 'UPI', pending: 'Pending / Baaki' },
  kn: { cash: 'ನಗದು', upi: 'ಯುಪಿಐ', pending: 'ಬಾಕಿ ಇದೆ' },
  te: { cash: 'నగదు', upi: 'UPI', pending: 'బాకీ ఉంది' },
  ta: { cash: 'ரொக்கம்', upi: 'UPI', pending: 'பாக்கி' },
  ml: { cash: 'പണം', upi: 'UPI', pending: 'ബാക്കി' },
  hi: { cash: 'नकद', upi: 'UPI', pending: 'बकाया / बाकी' },
};

export const quickVegetableNames: Record<Language, string[]> = {
  en: ['Tomato', 'Beans', 'Chilli', 'Onion', 'Potato', 'Capsicum', 'Brinjal', 'Coriander', 'Cabbage', 'Carrot'],
  kn: ['ಟೊಮೆಟೊ', 'ಬೀನ್ಸ್', 'ಮೆಣಸಿನಕಾಯಿ', 'ಈರುಳ್ಳಿ', 'ಆಲೂಗಡ್ಡೆ', 'ದೊಣ್ಣಮೆಣಸಿನಕಾಯಿ', 'ಬದನೆಕಾಯಿ', 'ಕೊತ್ತಂಬರಿ', 'ಎಲೆಕೋಸು', 'ಕ್ಯಾರೆಟ್'],
  te: ['టమాటా', 'బీన్స్', 'మిర్చి', 'ఉల్లిపాయ', 'బంగాళదుంప', 'క్యాప్సికం', 'వంకాయ', 'కొత్తిమీర', 'క్యాబేజీ', 'క్యారెట్'],
  ta: ['தக்காளி', 'பீன்ஸ்', 'மிளகாய்', 'வெங்காயம்', 'உருளைக்கிழங்கு', 'குடைமிளகாய்', 'கத்தரிக்காய்', 'கொத்தமல்லி', 'முட்டைகோஸ்', 'கேரட்'],
  ml: ['തക്കാളി', 'ബീൻസ്', 'മുളക്', 'ഉള്ളി', 'ഉരുളക്കിഴങ്ങ്', 'ക്യാപ്സിക്കം', 'വഴുതന', 'മല്ലിയില', 'കാബേജ്', 'കാരറ്റ്'],
  hi: ['टमाटर', 'बीन्स', 'मिर्च', 'प्याज़', 'आलू', 'शिमला मिर्च', 'बैंगन', 'धनिया', 'पत्तागोभी', 'गाजर'],
};

// DB columns store these as plain TEXT, so a stored value might in principle
// not match the known vocab (e.g. data edited outside the app). These lookups
// fall back to the raw stored string instead of crashing on an unknown key.
export function areaUnitLabel(language: Language, unit: string): string {
  return (areaUnitLabels[language] ?? areaUnitLabels.en)[unit as AreaUnit] ?? unit;
}
export function quantityUnitLabel(language: Language, unit: string): string {
  return (quantityUnitLabels[language] ?? quantityUnitLabels.en)[unit as QuantityUnit] ?? unit;
}
export function seasonLabel(language: Language, season: string): string {
  return (seasonLabels[language] ?? seasonLabels.en)[season as Season] ?? season;
}
export function expenseCategoryLabel(language: Language, category: string): string {
  return (expenseCategoryLabels[language] ?? expenseCategoryLabels.en)[category as ExpenseCategory] ?? category;
}
export function incomeCategoryLabel(language: Language, category: string): string {
  return (incomeCategoryLabels[language] ?? incomeCategoryLabels.en)[category as IncomeCategory] ?? category;
}
export function marketUnitLabel(language: Language, unit: string): string {
  return (marketUnitLabels[language] ?? marketUnitLabels.en)[unit as MarketUnit] ?? unit;
}
export function marketPaymentStatusLabel(language: Language, status: string): string {
  return (marketPaymentStatusLabels[language] ?? marketPaymentStatusLabels.en)[status as MarketPaymentStatus] ?? status;
}
