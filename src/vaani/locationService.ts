import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { lookupIndianPincode } from '../services/pincodeService';
import {
  mapCoordsToStateLanguage,
  mapStateNameToLanguage,
  type SupportedLanguageCode,
} from '../services/regionLanguage';
import { VaaniLang, VaaniLocation } from './types';

const VAANI_LOCATION_CACHE_KEY = '@bs_vaani_location_v2';

interface KnownPlaceEntry {
  names: string[];
  placeName: string;
  district: string;
  state: string;
  lat: number;
  lon: number;
}

/**
 * Built-in South Indian villages, towns, and APMC district hubs for instant
 * offline geocoding and reverse-geocode fallback when network is weak.
 */
const KNOWN_SOUTH_INDIAN_PLACES: KnownPlaceEntry[] = [
  { names: ['karahalli', 'karahally'], placeName: 'Karahalli', district: 'Bengaluru Rural', state: 'Karnataka', lat: 13.2856, lon: 77.7419 },
  { names: ['bangarapet', 'bangarpet'], placeName: 'Bangarapet', district: 'Kolar', state: 'Karnataka', lat: 12.9906, lon: 78.1779 },
  { names: ['kolar', 'ಕೋಲಾರ', 'कोलार'], placeName: 'Kolar', district: 'Kolar', state: 'Karnataka', lat: 13.1367, lon: 78.1292 },
  { names: ['malur'], placeName: 'Malur', district: 'Kolar', state: 'Karnataka', lat: 13.0046, lon: 77.9383 },
  { names: ['mulbagal'], placeName: 'Mulbagal', district: 'Kolar', state: 'Karnataka', lat: 13.1643, lon: 78.3951 },
  { names: ['chikkaballapur', 'chikkaballapura', 'chickballapur', 'ಚಿಕ್ಕಬಳ್ಳಾಪುರ'], placeName: 'Chikkaballapur', district: 'Chikkaballapur', state: 'Karnataka', lat: 13.4355, lon: 77.7315 },
  { names: ['devanahalli'], placeName: 'Devanahalli', district: 'Bengaluru Rural', state: 'Karnataka', lat: 13.2473, lon: 77.7131 },
  { names: ['doddaballapur', 'doddaballapura'], placeName: 'Doddaballapur', district: 'Bengaluru Rural', state: 'Karnataka', lat: 13.2957, lon: 77.5378 },
  { names: ['hoskote'], placeName: 'Hoskote', district: 'Bengaluru Rural', state: 'Karnataka', lat: 13.0707, lon: 77.7981 },
  { names: ['bengaluru', 'bangalore', 'yeshwanthpur', 'kr market', 'ಬೆಂಗಳೂರು'], placeName: 'Bengaluru', district: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lon: 77.5946 },
  { names: ['mandya', 'ಮಂಡ್ಯ'], placeName: 'Mandya', district: 'Mandya', state: 'Karnataka', lat: 12.5218, lon: 76.8951 },
  { names: ['mysuru', 'mysore', 'ಮೈಸೂರು'], placeName: 'Mysuru', district: 'Mysuru', state: 'Karnataka', lat: 12.2958, lon: 76.6394 },
  { names: ['tumakuru', 'tumkur', 'ತುಮಕೂರು'], placeName: 'Tumakuru', district: 'Tumakuru', state: 'Karnataka', lat: 13.3379, lon: 77.1173 },
  { names: ['chitradurga', 'ಚಿತ್ರದುರ್ಗ'], placeName: 'Chitradurga', district: 'Chitradurga', state: 'Karnataka', lat: 14.2251, lon: 76.3980 },
  { names: ['hubballi', 'hubli', 'dharwad', 'ಹುಬ್ಬಳ್ಳಿ'], placeName: 'Hubballi', district: 'Dharwad', state: 'Karnataka', lat: 15.3647, lon: 75.1240 },
  { names: ['kalaburagi', 'gulbarga', 'ಕಲಬುರಗಿ'], placeName: 'Kalaburagi', district: 'Kalaburagi', state: 'Karnataka', lat: 17.3297, lon: 76.8343 },
  { names: ['belagavi', 'belgaum'], placeName: 'Belagavi', district: 'Belagavi', state: 'Karnataka', lat: 15.8497, lon: 74.4977 },
  { names: ['shivamogga', 'shimoga'], placeName: 'Shivamogga', district: 'Shivamogga', state: 'Karnataka', lat: 13.9299, lon: 75.5681 },
  { names: ['hassan'], placeName: 'Hassan', district: 'Hassan', state: 'Karnataka', lat: 13.0068, lon: 76.0996 },
  { names: ['madanapalle', 'madanapalli', 'మదనపల్లె'], placeName: 'Madanapalle', district: 'Annamayya', state: 'Andhra Pradesh', lat: 13.5503, lon: 78.5029 },
  { names: ['chittoor', 'చిత్తూరు'], placeName: 'Chittoor', district: 'Chittoor', state: 'Andhra Pradesh', lat: 13.2172, lon: 79.1003 },
  { names: ['tirupati', 'తిరుపతి'], placeName: 'Tirupati', district: 'Tirupati', state: 'Andhra Pradesh', lat: 13.6288, lon: 79.4192 },
  { names: ['guntur', 'గుంటూరు'], placeName: 'Guntur', district: 'Guntur', state: 'Andhra Pradesh', lat: 16.3067, lon: 80.4365 },
  { names: ['vijayawada', 'విజయవాడ'], placeName: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', lat: 16.5062, lon: 80.6480 },
  { names: ['hyderabad', 'bowenpally', 'హైదరాబాద్'], placeName: 'Hyderabad', district: 'Hyderabad', state: 'Telangana', lat: 17.4685, lon: 78.4770 },
  { names: ['warangal', 'వరంగల్'], placeName: 'Warangal', district: 'Warangal', state: 'Telangana', lat: 17.9689, lon: 79.5941 },
  { names: ['hosur', 'ஓசூர்'], placeName: 'Hosur', district: 'Krishnagiri', state: 'Tamil Nadu', lat: 12.7409, lon: 77.8253 },
  { names: ['krishnagiri', 'கிருஷ்ணகிரி'], placeName: 'Krishnagiri', district: 'Krishnagiri', state: 'Tamil Nadu', lat: 12.5186, lon: 78.2137 },
  { names: ['chennai', 'koyambedu', 'சென்னை'], placeName: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', lat: 13.0694, lon: 80.1948 },
  { names: ['coimbatore', 'கோயம்புத்தூர்'], placeName: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lon: 76.9558 },
  { names: ['salem', 'சேலம்'], placeName: 'Salem', district: 'Salem', state: 'Tamil Nadu', lat: 11.6643, lon: 78.1460 },
  { names: ['madurai', 'மதுரை'], placeName: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lon: 78.1198 },
  { names: ['ernakulam', 'kochi', 'cochin', 'എറണാകുളം', 'കൊച്ചി'], placeName: 'Ernakulam', district: 'Ernakulam', state: 'Kerala', lat: 9.9816, lon: 76.2999 },
  { names: ['kozhikode', 'calicut', 'കോഴിക്കോട്'], placeName: 'Kozhikode', district: 'Kozhikode', state: 'Kerala', lat: 11.2588, lon: 75.7804 },
  { names: ['thrissur', 'തൃശ്ശൂർ'], placeName: 'Thrissur', district: 'Thrissur', state: 'Kerala', lat: 10.5276, lon: 76.2144 },
  { names: ['palakkad', 'പാലക്കാട്'], placeName: 'Palakkad', district: 'Palakkad', state: 'Kerala', lat: 10.7867, lon: 76.6548 },
  { names: ['wayanad', 'വയനാട്'], placeName: 'Wayanad', district: 'Wayanad', state: 'Kerala', lat: 11.6854, lon: 76.1320 },
];

// Default before GPS resolves or if GPS is denied: English ('en-IN')
export const DEFAULT_VAANI_LOCATION: VaaniLocation = {
  latitude: 12.9906,
  longitude: 78.1779,
  placeName: 'Bangarapet',
  district: 'Kolar',
  state: 'Karnataka',
  displayLabel: 'Bangarapet, Kolar · Karnataka',
  autoLang: 'en-IN',
  source: 'default',
  updatedAtIso: new Date().toISOString(),
};

let cachedLocation: VaaniLocation | null = null;

export function mapLanguageCodeToVaaniLang(code: SupportedLanguageCode | null | undefined): VaaniLang {
  switch (code) {
    case 'kn':
      return 'kn-IN';
    case 'te':
      return 'te-IN';
    case 'ta':
      return 'ta-IN';
    case 'ml':
      return 'ml-IN';
    case 'hi':
      return 'hi-IN';
    default:
      return 'en-IN';
  }
}

export function mapVaaniLangToAppLang(lang: VaaniLang): SupportedLanguageCode {
  switch (lang) {
    case 'kn-IN':
      return 'kn';
    case 'te-IN':
      return 'te';
    case 'ta-IN':
      return 'ta';
    case 'ml-IN':
      return 'ml';
    case 'hi-IN':
      return 'hi';
    default:
      return 'en';
  }
}

export function resolveAutoLangForLocation(
  stateName?: string | null,
  lat?: number,
  lon?: number
): VaaniLang {
  const fromState = mapStateNameToLanguage(stateName);
  if (fromState) {
    return mapLanguageCodeToVaaniLang(fromState);
  }
  if (typeof lat === 'number' && typeof lon === 'number') {
    const box = mapCoordsToStateLanguage(lat, lon);
    return mapLanguageCodeToVaaniLang(box.lang);
  }
  return 'en-IN';
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function findNearestKnownPlace(lat: number, lon: number): KnownPlaceEntry {
  let best = KNOWN_SOUTH_INDIAN_PLACES[1];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const place of KNOWN_SOUTH_INDIAN_PLACES) {
    const d = haversineKm(lat, lon, place.lat, place.lon);
    if (d < bestDist) {
      bestDist = d;
      best = place;
    }
  }
  return best;
}

function cleanAreaPart(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/\b(district|taluk|taluka|tehsil|mandal|division|subdivision|sub-district|municipality|municipal corporation)\b/gi, '')
    .replace(/\bBangalore\b/gi, 'Bengaluru')
    .replace(/\bMysore\b/gi, 'Mysuru')
    .replace(/\bTumkur\b/gi, 'Tumakuru')
    .replace(/\bHubli\b/gi, 'Hubballi')
    .replace(/\bGulbarga\b/gi, 'Kalaburagi')
    .replace(/\s+/g, ' ')
    .replace(/^,\s*|,\s*$/g, '')
    .trim();
}

function stripUrbanRural(s: string): string {
  return s.replace(/\b(urban|rural)\b/gi, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Formats clean, concise area strings such as:
 * - "Bangarapet, Kolar · Karnataka"
 * - "Kolar · Karnataka"
 * - "Bengaluru · Karnataka"
 */
export function formatCleanAreaLabel(
  rawPlace: string,
  rawDistrict: string,
  rawState: string
): string {
  const place = cleanAreaPart(rawPlace);
  const district = cleanAreaPart(rawDistrict);
  const state = cleanAreaPart(rawState);

  const normPlace = stripUrbanRural(place);
  const normDistrict = stripUrbanRural(district);

  let primary = '';
  if (place && district && normPlace !== normDistrict && !normDistrict.includes(normPlace) && !normPlace.includes(normDistrict)) {
    primary = `${place}, ${district}`;
  } else {
    primary = place || district;
  }

  if (primary && state && primary.toLowerCase() !== state.toLowerCase()) {
    return `${primary} · ${state}`;
  }
  return primary || state || 'Bangarapet, Kolar · Karnataka';
}

const LOCALIZED_PLACE_TOKENS: Record<string, Partial<Record<VaaniLang, string>>> = {
  // States & UTs
  karnataka: { 'kn-IN': 'ಕರ್ನಾಟಕ', 'te-IN': 'కర్ణాటక', 'ta-IN': 'கர்நாடகா', 'ml-IN': 'കർണാടക', 'hi-IN': 'कर्नाटक' },
  'andhra pradesh': { 'kn-IN': 'ಆಂಧ್ರಪ್ರದೇಶ', 'te-IN': 'ఆంధ్రప్రదేశ్', 'ta-IN': 'ஆந்திரப் பிரதேசம்', 'ml-IN': 'ആന്ധ്രാപ്രദേശ്', 'hi-IN': 'आंध्र प्रदेश' },
  telangana: { 'kn-IN': 'ತೆಲಂಗಾಣ', 'te-IN': 'తెలంగాణ', 'ta-IN': 'தெலுங்கானா', 'ml-IN': 'തെലങ്കാന', 'hi-IN': 'तेलंगाना' },
  'tamil nadu': { 'kn-IN': 'ತಮಿಳುನಾಡು', 'te-IN': 'తమిళనాడు', 'ta-IN': 'தமிழ்நாடு', 'ml-IN': 'തമിഴ്‌നാട്', 'hi-IN': 'तमिलनाडु' },
  kerala: { 'kn-IN': 'ಕೇರಳ', 'te-IN': 'కేరళ', 'ta-IN': 'கேரளா', 'ml-IN': 'കേരളം', 'hi-IN': 'केरल' },
  maharashtra: { 'kn-IN': 'ಮಹಾರಾಷ್ಟ್ರ', 'te-IN': 'మహారాష్ట్ర', 'ta-IN': 'மகாராஷ்டிரா', 'ml-IN': 'മഹാരാഷ്ട്ര', 'hi-IN': 'महाराष्ट्र' },
  puducherry: { 'kn-IN': 'ಪುದುಚೇರಿ', 'te-IN': 'పుదుచ్చేరి', 'ta-IN': 'புதுச்சேரி', 'ml-IN': 'പുതുച്ചേരി', 'hi-IN': 'पुदुचेरी' },
  delhi: { 'kn-IN': 'ದೆಹಲಿ', 'te-IN': 'ఢిల్లీ', 'ta-IN': 'டெல்லி', 'ml-IN': 'ഡൽഹി', 'hi-IN': 'दिल्ली' },
  india: { 'kn-IN': 'ಭಾರತ', 'te-IN': 'భారతదేశం', 'ta-IN': 'இந்தியா', 'ml-IN': 'ഇന്ത്യ', 'hi-IN': 'भारत' },
  // Towns & Districts
  bangarapet: { 'kn-IN': 'ಬಂಗಾರಪೇಟೆ', 'te-IN': 'బంగారుపేట', 'ta-IN': 'பங்காரப்பேட்டை', 'ml-IN': 'ബംഗാരപ്പേട്ട്', 'hi-IN': 'बंगारपेट' },
  kolar: { 'kn-IN': 'ಕೋಲಾರ', 'te-IN': 'కోలార్', 'ta-IN': 'கோலார்', 'ml-IN': 'കോലാർ', 'hi-IN': 'कोलार' },
  karahalli: { 'kn-IN': 'ಕಾರಹಳ್ಳಿ', 'te-IN': 'కారహళ్లి', 'ta-IN': 'காரஹள்ளி', 'ml-IN': 'കാരഹള്ളി', 'hi-IN': 'करहल्ली' },
  malur: { 'kn-IN': 'ಮಾಲೂರು', 'te-IN': 'మాలూరు', 'ta-IN': 'மாலூர்', 'ml-IN': 'മാലൂർ', 'hi-IN': 'मालूर' },
  mulbagal: { 'kn-IN': 'ಮುಳಬಾಗಿಲು', 'te-IN': 'ముళబాగిలు', 'ta-IN': 'முள்பாகல்', 'ml-IN': 'മുളബാഗിൽ', 'hi-IN': 'मुलबागल' },
  chikkaballapur: { 'kn-IN': 'ಚಿಕ್ಕಬಳ್ಳಾಪುರ', 'te-IN': 'చిక్కబళ్లాపుర', 'ta-IN': 'சிக்கபள்ளாப்பூர்', 'ml-IN': 'ചിക്കബല്ലാപൂർ', 'hi-IN': 'चिक्कबल्लापुर' },
  devanahalli: { 'kn-IN': 'ದೇವನಹಳ್ಳಿ', 'te-IN': 'దేవనహళ్లి', 'ta-IN': 'தேவனஹள்ளி', 'ml-IN': 'ദേവനഹള്ളി', 'hi-IN': 'देवनहल्ली' },
  doddaballapur: { 'kn-IN': 'ದೊಡ್ಡಬಳ್ಳಾಪುರ', 'te-IN': 'దొడ్డబళ్లాపుర', 'ta-IN': 'தொட்டபள்ளாப்பூர்', 'ml-IN': 'ദൊഡ്ഡബല്ലാപൂർ', 'hi-IN': 'दोड्डबल्लापुर' },
  hoskote: { 'kn-IN': 'ಹೊಸಕೋಟೆ', 'te-IN': 'హోసకోట', 'ta-IN': 'ஹொசக்கோட்டை', 'ml-IN': 'ഹൊസക്കോട്ട', 'hi-IN': 'होसकोटे' },
  bengaluru: { 'kn-IN': 'ಬೆಂಗಳೂರು', 'te-IN': 'బెంగళూరు', 'ta-IN': 'பெங்களூரு', 'ml-IN': 'ബെംഗളൂരു', 'hi-IN': 'बेंगलुरु' },
  'bengaluru rural': { 'kn-IN': 'ಬೆಂಗಳೂರು ಗ್ರಾಮಾಂತರ', 'te-IN': 'బెంగళూరు రూరల్', 'ta-IN': 'பெங்களூரு ஊரகம்', 'ml-IN': 'ബെംഗളൂരു റൂറൽ', 'hi-IN': 'बेंगलुरु ग्रामीण' },
  'bengaluru urban': { 'kn-IN': 'ಬೆಂಗಳೂರು ನಗರ', 'te-IN': 'బెంగళూరు అర్బన్', 'ta-IN': 'பெங்களூரு நகரம்', 'ml-IN': 'ബെംഗളൂരു നഗരം', 'hi-IN': 'बेंगलुरु शहरी' },
  mandya: { 'kn-IN': 'ಮಂಡ್ಯ', 'te-IN': 'మండ్యా', 'ta-IN': 'மாண்டியா', 'ml-IN': 'മണ്ഡ്യ', 'hi-IN': 'मांड्या' },
  mysuru: { 'kn-IN': 'ಮೈಸೂರು', 'te-IN': 'మైసూరు', 'ta-IN': 'மைசூரு', 'ml-IN': 'മൈസൂരു', 'hi-IN': 'मैसूरु' },
  tumakuru: { 'kn-IN': 'ತುಮಕೂರು', 'te-IN': 'తుమకూరు', 'ta-IN': 'துமக்கூரு', 'ml-IN': 'തുമകൂരു', 'hi-IN': 'तुमकुरु' },
  chitradurga: { 'kn-IN': 'ಚಿತ್ರದುರ್ಗ', 'te-IN': 'చిత్రదుర్గ', 'ta-IN': 'சித்ரதுர்கா', 'ml-IN': 'ചിത്രദുർഗ്ഗ', 'hi-IN': 'चित्रदुर्ग' },
  hubballi: { 'kn-IN': 'ಹುಬ್ಬಳ್ಳಿ', 'te-IN': 'హుబ్బళ్లి', 'ta-IN': 'ஹுப்பள்ளி', 'ml-IN': 'ഹുബ്ബള്ളി', 'hi-IN': 'हुब्बल्ली' },
  dharwad: { 'kn-IN': 'ಧಾರವಾಡ', 'te-IN': 'ధార్వాడ్', 'ta-IN': 'தார்வாட்', 'ml-IN': 'ധാർവാഡ്', 'hi-IN': 'धारवाड़' },
  kalaburagi: { 'kn-IN': 'ಕಲಬುರಗಿ', 'te-IN': 'కలబురిగి', 'ta-IN': 'கலபுரகி', 'ml-IN': 'കലബുറഗി', 'hi-IN': 'कलबुर्गी' },
  belagavi: { 'kn-IN': 'ಬೆಳಗಾವಿ', 'te-IN': 'బెలగావి', 'ta-IN': 'பெலகவி', 'ml-IN': 'ബെലഗാവി', 'hi-IN': 'बेलगावी' },
  shivamogga: { 'kn-IN': 'ಶಿವಮೊಗ್ಗ', 'te-IN': 'శివమొగ్గ', 'ta-IN': 'சிவமொக்கா', 'ml-IN': 'ശിവമൊഗ്ഗ', 'hi-IN': 'शिवमोगा' },
  hassan: { 'kn-IN': 'ಹಾಸನ', 'te-IN': 'హాసన్', 'ta-IN': 'ஹாசன்', 'ml-IN': 'ഹാസൻ', 'hi-IN': 'हासन' },
  madanapalle: { 'kn-IN': 'ಮದನಪಲ್ಲೆ', 'te-IN': 'మదనపల్లె', 'ta-IN': 'மதனப்பள்ளி', 'ml-IN': 'മദനപ്പള്ളി', 'hi-IN': 'मदनपल्ले' },
  annamayya: { 'kn-IN': 'ಅನ್ನಮಯ್ಯ', 'te-IN': 'అన్నమయ్య', 'ta-IN': 'அன்னமய்யா', 'ml-IN': 'അന്നമയ്യ', 'hi-IN': 'अन्नमय्या' },
  chittoor: { 'kn-IN': 'ಚಿತ್ತೂರು', 'te-IN': 'చిత్తూరు', 'ta-IN': 'சித்தூர்', 'ml-IN': 'ചിറ്റൂർ', 'hi-IN': 'चित्तूर' },
  tirupati: { 'kn-IN': 'ತಿರುಪತಿ', 'te-IN': 'తిరుపతి', 'ta-IN': 'திருப்பதி', 'ml-IN': 'തിരുപ്പതി', 'hi-IN': 'तिरुपति' },
  guntur: { 'kn-IN': 'ಗುಂಟೂರು', 'te-IN': 'గుంటూరు', 'ta-IN': 'குண்டூர்', 'ml-IN': 'ഗുണ്ടൂർ', 'hi-IN': 'गुंटूर' },
  vijayawada: { 'kn-IN': 'ವಿಜಯವಾಡ', 'te-IN': 'విజయవాడ', 'ta-IN': 'விஜயவாடா', 'ml-IN': 'വിജയവാഡ', 'hi-IN': 'विजयवाड़ा' },
  hyderabad: { 'kn-IN': 'ಹೈದರಾಬಾದ್', 'te-IN': 'హైదరాబాద్', 'ta-IN': 'ஹைதராபாத்', 'ml-IN': 'ഹൈദരാബാദ്', 'hi-IN': 'हैदराबाद' },
  warangal: { 'kn-IN': 'ವರಂಗಲ್', 'te-IN': 'వరంగల్', 'ta-IN': 'வாரங்கல்', 'ml-IN': 'വാറംഗൽ', 'hi-IN': 'वारंगल' },
  hosur: { 'kn-IN': 'ಹೊಸೂರು', 'te-IN': 'హోసూరు', 'ta-IN': 'ஓசூர்', 'ml-IN': 'ഹൊസൂർ', 'hi-IN': 'होसूर' },
  krishnagiri: { 'kn-IN': 'ಕೃಷ್ಣಗಿರಿ', 'te-IN': 'కృష్ణగిరి', 'ta-IN': 'கிருஷ்ணகிரி', 'ml-IN': 'കൃഷ്ണഗിരി', 'hi-IN': 'कृष्णगिरि' },
  chennai: { 'kn-IN': 'ಚೆನ್ನೈ', 'te-IN': 'చెన్నై', 'ta-IN': 'சென்னை', 'ml-IN': 'ചെന്നൈ', 'hi-IN': 'चेन्नई' },
  coimbatore: { 'kn-IN': 'ಕೊಯಮತ್ತೂರು', 'te-IN': 'కోయంబత్తూరు', 'ta-IN': 'கோயம்புத்தூர்', 'ml-IN': 'കോയമ്പത്തൂർ', 'hi-IN': 'कोयंबटूर' },
  salem: { 'kn-IN': 'ಸೇಲಂ', 'te-IN': 'సేలం', 'ta-IN': 'சேலம்', 'ml-IN': 'സേലം', 'hi-IN': 'सेलम' },
  madurai: { 'kn-IN': 'ಮದುರೈ', 'te-IN': 'మధురై', 'ta-IN': 'மதுரை', 'ml-IN': 'മധുരൈ', 'hi-IN': 'मदुरै' },
  ernakulam: { 'kn-IN': 'ಎರ್ನಾಕುಲಂ', 'te-IN': 'ఎర్నాకుళం', 'ta-IN': 'எர்ணாகுளம்', 'ml-IN': 'എറണാകുളം', 'hi-IN': 'एर्नाकुलम' },
  kochi: { 'kn-IN': 'ಕೊಚ್ಚಿ', 'te-IN': 'కొచ్చి', 'ta-IN': 'கொச்சி', 'ml-IN': 'കൊച്ചി', 'hi-IN': 'कोच्चि' },
  kozhikode: { 'kn-IN': 'ಕೋಝಿಕ್ಕೋಡ್', 'te-IN': 'కోజికోడ్', 'ta-IN': 'கோழிக்கோடு', 'ml-IN': 'കോഴിക്കോട്', 'hi-IN': 'कोझिकोड' },
  thrissur: { 'kn-IN': 'ತ್ರಿಶೂರ್', 'te-IN': 'త్రిస్సూర్', 'ta-IN': 'திருச்சூர்', 'ml-IN': 'തൃശ്ശൂർ', 'hi-IN': 'त्रिशूर' },
  palakkad: { 'kn-IN': 'ಪಾಲಕ್ಕಾಡ್', 'te-IN': 'పాలక్కాడ్', 'ta-IN': 'பாலக்காடு', 'ml-IN': 'പാലക്കാട്', 'hi-IN': 'पलक्कड़' },
  wayanad: { 'kn-IN': 'ವಯನಾಡ್', 'te-IN': 'వయనాడ్', 'ta-IN': 'வயநாடு', 'ml-IN': 'വയനാട്', 'hi-IN': 'वायनाड' },
};

function localizePlaceToken(raw: string, lang: VaaniLang): string {
  const clean = cleanAreaPart(raw);
  if (!clean || lang === 'en-IN' || lang === 'kn-en') return clean;
  const hit = LOCALIZED_PLACE_TOKENS[clean.toLowerCase()];
  return hit?.[lang] ?? clean;
}

/**
 * Localizes a place/district/state triplet into a clean native-script area string
 * (e.g., "ಬಂಗಾರಪೇಟೆ, ಕೋಲಾರ · ಕರ್ನಾಟಕ" in Kannada, "కోలార్ · కర్ణాటక" in Telugu).
 */
export function localizePlaceLabel(
  rawPlace: string,
  rawDistrict: string,
  rawState: string,
  lang: VaaniLang
): string {
  if (lang === 'en-IN' || lang === 'kn-en') {
    return formatCleanAreaLabel(rawPlace, rawDistrict, rawState);
  }
  const place = localizePlaceToken(rawPlace, lang);
  const district = localizePlaceToken(rawDistrict, lang);
  const state = localizePlaceToken(rawState, lang);

  const normPlace = stripUrbanRural(cleanAreaPart(rawPlace));
  const normDistrict = stripUrbanRural(cleanAreaPart(rawDistrict));

  let primary = '';
  if (
    place &&
    district &&
    normPlace !== normDistrict &&
    !normDistrict.includes(normPlace) &&
    !normPlace.includes(normDistrict)
  ) {
    primary = `${place}, ${district}`;
  } else {
    primary = place || district;
  }

  if (primary && state && primary.toLowerCase() !== state.toLowerCase()) {
    return `${primary} · ${state}`;
  }
  return primary || state || localizePlaceLabel('Bangarapet', 'Kolar', 'Karnataka', lang);
}

async function saveLocationCache(loc: VaaniLocation): Promise<void> {
  cachedLocation = loc;
  try {
    await AsyncStorage.setItem(VAANI_LOCATION_CACHE_KEY, JSON.stringify(loc));
  } catch {
    // Non-fatal
  }
}

export async function loadCachedVaaniLocation(): Promise<VaaniLocation | null> {
  if (cachedLocation) return cachedLocation;
  try {
    const raw = await AsyncStorage.getItem(VAANI_LOCATION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VaaniLocation>;
    if (typeof parsed?.latitude === 'number' && typeof parsed?.longitude === 'number') {
      const placeName = cleanAreaPart(parsed.placeName) || 'Bangarapet';
      const district = cleanAreaPart(parsed.district) || 'Kolar';
      const state = cleanAreaPart(parsed.state) || 'Karnataka';
      const loc: VaaniLocation = {
        latitude: parsed.latitude,
        longitude: parsed.longitude,
        placeName,
        district,
        state,
        displayLabel: formatCleanAreaLabel(placeName, district, state),
        autoLang: resolveAutoLangForLocation(state, parsed.latitude, parsed.longitude),
        source: 'cache',
        updatedAtIso: parsed.updatedAtIso || new Date().toISOString(),
      };
      cachedLocation = loc;
      return loc;
    }
  } catch {
    // Ignore corrupted cache
  }
  return null;
}

async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number
): Promise<{ placeName: string; district: string; state: string }> {
  // 1. Native reverse geocode via expo-location
  if (Platform.OS !== 'web') {
    try {
      const res = await Promise.race([
        Location.reverseGeocodeAsync({ latitude, longitude }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4500)),
      ]);
      const addr = res?.[0];
      if (addr) {
        const placeName = cleanAreaPart(addr.city || addr.district || addr.subregion || addr.name);
        const district = cleanAreaPart(addr.subregion || addr.district || addr.city);
        const state = cleanAreaPart(addr.region);
        if (placeName || district) {
          const fallback = findNearestKnownPlace(latitude, longitude);
          return {
            placeName: placeName || fallback.placeName,
            district: district || fallback.district,
            state: state || fallback.state,
          };
        }
      }
    } catch {
      // Fall through to web/offline fallback
    }
  }

  // 2. Keyless CORS-friendly reverse geocode (BigDataCloud free client endpoint)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const resp = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (resp.ok) {
      const json = (await resp.json()) as {
        locality?: string;
        city?: string;
        principalSubdivision?: string;
        localityInfo?: { administrative?: { name?: string; order?: number }[] };
      };
      const placeName = cleanAreaPart(json.locality || json.city);
      const adminList = json.localityInfo?.administrative ?? [];
      const districtObj = adminList.find((a) => /district/i.test(a.name ?? ''));
      const district = cleanAreaPart(districtObj?.name ?? json.city);
      const state = cleanAreaPart(json.principalSubdivision);
      if (placeName || district) {
        const fallback = findNearestKnownPlace(latitude, longitude);
        return {
          placeName: placeName || fallback.placeName,
          district: district || fallback.district,
          state: state || fallback.state,
        };
      }
    }
  } catch {
    // Offline fallback below
  }

  // 3. Offline nearest South Indian town fallback
  const nearest = findNearestKnownPlace(latitude, longitude);
  return {
    placeName: nearest.placeName,
    district: nearest.district,
    state: nearest.state,
  };
}

function getBrowserCoords(
  timeoutMs: number,
  highAccuracy: boolean
): Promise<{ latitude: number; longitude: number } | null> {
  if (
    Platform.OS !== 'web' ||
    typeof navigator === 'undefined' ||
    !navigator.geolocation ||
    typeof navigator.geolocation.getCurrentPosition !== 'function'
  ) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: { latitude: number; longitude: number } | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(timer);
          finish({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        },
        () => {
          clearTimeout(timer);
          finish(null);
        },
        {
          enableHighAccuracy: highAccuracy,
          timeout: timeoutMs,
          maximumAge: highAccuracy ? 0 : 5 * 60 * 1000,
        }
      );
    } catch {
      clearTimeout(timer);
      finish(null);
    }
  });
}

async function getNativeCoords(
  highAccuracy: boolean
): Promise<{ latitude: number; longitude: number } | null> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return null;
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({
        accuracy: highAccuracy ? Location.Accuracy.High : Location.Accuracy.Balanced,
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), highAccuracy ? 8000 : 6000)),
    ]);
    if (pos && 'coords' in pos && pos.coords) {
      return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    }
    if (!highAccuracy) {
      const last = await Location.getLastKnownPositionAsync({ maxAge: 30 * 60 * 1000 }).catch(() => null);
      if (last?.coords) {
        return { latitude: last.coords.latitude, longitude: last.coords.longitude };
      }
    }
  } catch {
    // Non-fatal
  }
  return null;
}

/**
 * Fetches & reverse-geocodes exact GPS coordinates into a clean area label
 * (e.g., "Bangarapet, Kolar · Karnataka") and state-mapped language.
 */
export async function getUserLocation(options?: { forceRefresh?: boolean }): Promise<VaaniLocation> {
  const force = Boolean(options?.forceRefresh);
  if (!force && cachedLocation && cachedLocation.source === 'gps') {
    return cachedLocation;
  }

  const stored = !force ? await loadCachedVaaniLocation() : null;

  const coords =
    Platform.OS === 'web'
      ? await getBrowserCoords(force ? 7500 : 5000, force)
      : await getNativeCoords(force);

  if (coords) {
    const rev = await reverseGeocodeCoordinates(coords.latitude, coords.longitude);
    const loc: VaaniLocation = {
      latitude: coords.latitude,
      longitude: coords.longitude,
      placeName: rev.placeName,
      district: rev.district,
      state: rev.state,
      displayLabel: formatCleanAreaLabel(rev.placeName, rev.district, rev.state),
      autoLang: resolveAutoLangForLocation(rev.state, coords.latitude, coords.longitude),
      source: 'gps',
      updatedAtIso: new Date().toISOString(),
    };
    await saveLocationCache(loc);
    return loc;
  }

  if (stored) {
    return stored;
  }

  return { ...DEFAULT_VAANI_LOCATION };
}

/**
 * Resolves an explicitly requested place name (e.g. "Karahalli", "Coimbatore", "Madanapalle")
 * via Open-Meteo Geocoding API (no API key) with instant built-in South Indian offline fallback.
 */
export async function geocodePlaceName(placeQuery: string): Promise<VaaniLocation | null> {
  const clean = placeQuery.trim().replace(/[?,!.]+$/g, '').trim();
  if (!clean || clean.length < 2) return null;
  const lower = clean.toLowerCase();

  // 1. Fast built-in South Indian place match
  const localMatch = KNOWN_SOUTH_INDIAN_PLACES.find((entry) =>
    entry.names.some((n) => lower === n || lower.includes(n))
  );
  if (localMatch) {
    return {
      latitude: localMatch.lat,
      longitude: localMatch.lon,
      placeName: localMatch.placeName,
      district: localMatch.district,
      state: localMatch.state,
      displayLabel: formatCleanAreaLabel(localMatch.placeName, localMatch.district, localMatch.state),
      autoLang: resolveAutoLangForLocation(localMatch.state, localMatch.lat, localMatch.lon),
      source: 'geocode',
      updatedAtIso: new Date().toISOString(),
    };
  }

  // 2. Live Open-Meteo Geocoding API (free, no API key, prefers India)
  try {
    const url =
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}` +
      `&count=5&language=en&format=json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;

    const json = (await resp.json()) as {
      results?: {
        name?: string;
        latitude?: number;
        longitude?: number;
        country_code?: string;
        admin1?: string;
        admin2?: string;
      }[];
    };
    const results = json.results ?? [];
    if (results.length === 0) return null;

    const picked = results.find((r) => r.country_code === 'IN') ?? results[0];
    if (typeof picked.latitude !== 'number' || typeof picked.longitude !== 'number') {
      return null;
    }

    const placeName = cleanAreaPart(picked.name) || clean;
    const state = cleanAreaPart(picked.admin1) || 'India';
    const district = cleanAreaPart(picked.admin2) || placeName;
    return {
      latitude: picked.latitude,
      longitude: picked.longitude,
      placeName,
      district,
      state,
      displayLabel: formatCleanAreaLabel(placeName, district, state),
      autoLang: resolveAutoLangForLocation(state, picked.latitude, picked.longitude),
      source: 'geocode',
      updatedAtIso: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function extractPlaceFromQuery(rawQuery: string): string | null {
  const clean = rawQuery.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();

  for (const place of KNOWN_SOUTH_INDIAN_PLACES) {
    for (const alias of place.names) {
      if (alias.length >= 4 && lower.includes(alias)) {
        return place.placeName;
      }
    }
  }

  const prepMatch =
    /\b(?:in|at|for|near|around)\s+([a-zA-Z][a-zA-Z\s-]{2,28})/i.exec(clean);
  if (prepMatch) {
    const candidate = prepMatch[1]
      .replace(
        /\b(today|tomorrow|now|weather|rain|forecast|price|prices|rate|rates|mandi|market|apmc|spray|spraying|window|heat|spoilage|risk|and|or)\b.*$/i,
        ''
      )
      .trim();
    if (
      candidate.length >= 3 &&
      !/^(my|our|this|that|the|local|nearby|current|today|tomorrow|farm|field|shop|area|district|village)$/i.test(
        candidate
      )
    ) {
      return candidate;
    }
  }

  const prefixMatch =
    /^([a-zA-Z][a-zA-Z-]{2,22})\s+(?:weather|rain|forecast|havamana|mausam|vanilai|climate|temperature)\b/i.exec(
      clean
    );
  if (prefixMatch) {
    const candidate = prefixMatch[1].trim();
    if (
      !/^(today|todays|tomorrow|live|local|current|check|get|show|tell|what|how|heat|spoilage|spray|spraying|farm|my)$/i.test(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Resolves a 6-digit Indian PIN code via India Post (`api.postalpincode.in`)
 * and geocodes its taluk/district/state into a full `VaaniLocation` for live
 * weather, soil irrigation, nearby vets, and Agmarknet mandi filtering.
 */
export async function resolveIndianPincodeLocation(pincode: string): Promise<VaaniLocation | null> {
  const pinInfo = await lookupIndianPincode(pincode);
  if (!pinInfo) return null;

  const placeCandidates = [
    pinInfo.taluk && pinInfo.taluk !== pinInfo.district ? `${pinInfo.taluk}, ${pinInfo.district}` : '',
    pinInfo.postOffice,
    pinInfo.taluk,
    pinInfo.district,
  ].filter(Boolean);

  for (const candidate of placeCandidates) {
    const geo = await geocodePlaceName(candidate);
    if (geo) {
      const placeName = cleanAreaPart(pinInfo.taluk || pinInfo.postOffice) || geo.placeName;
      const district = cleanAreaPart(pinInfo.district) || geo.district;
      const state = cleanAreaPart(pinInfo.state) || geo.state;
      return {
        latitude: geo.latitude,
        longitude: geo.longitude,
        placeName,
        district,
        state,
        displayLabel: formatCleanAreaLabel(placeName, district, state),
        autoLang: resolveAutoLangForLocation(state, geo.latitude, geo.longitude),
        source: 'geocode',
        updatedAtIso: new Date().toISOString(),
      };
    }
  }

  return null;
}

export function getVaaniLangNativeBadge(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN':
      return 'ಕನ್ನಡ';
    case 'kn-en':
      return 'English + ಕನ್ನಡ';
    case 'te-IN':
      return 'తెలుగు';
    case 'ta-IN':
      return 'தமிழ்';
    case 'ml-IN':
      return 'മലയാളം';
    case 'hi-IN':
      return 'हिन्दी';
    default:
      return 'English';
  }
}
