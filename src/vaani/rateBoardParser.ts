import { todayDateString } from '../utils/format';
import { VaaniLang } from './types';

export interface RateBoardItem {
  name: string;
  price: number;
}

export function hasRateBoardSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  return /\brate\s*board\b|ದರ\s*ಪಟ್ಟಿ|రేట్\s*బోర్డ్|விலை\s*பலகை|റേറ്റ്\s*ബോർഡ്|रेट\s*बोर्ड|today'?s?\s+rate\s*board/i.test(
    combined
  );
}

function titleCase(word: string): string {
  return word
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

/**
 * Parses spoken/typed rate board strings such as:
 * "rate board tomato 30 onion 40 banana 55"
 * "rate board tomato ₹30, onion 40, beans 60"
 */
export function parseRateBoardItems(raw: string): RateBoardItem[] {
  const stripped = raw
    .replace(
      /^(?:today'?s?\s+)?(?:daily\s+)?(?:shop\s+)?(?:rate\s*board|ದರ\s*ಪಟ್ಟಿ|రేట్\s*బోర్డ్|விலை\s*பலகை|റേറ്റ്\s*ബോർഡ്|रेट\s*बोर्ड)\s*[:-]?\s*/i,
      ''
    )
    .trim();

  if (!stripped) return [];

  const items: RateBoardItem[] = [];
  const pairRegex =
    /([a-zA-Z\u0900-\u0D7F][a-zA-Z\u0900-\u0D7F\s-]{1,22}?)\s*(?:@|₹|rs\.?|rupees?|-|:)?\s*(\d+(?:\.\d+)?)\b/gi;

  let match: RegExpExecArray | null;
  while ((match = pairRegex.exec(stripped)) !== null) {
    const rawName = match[1]
      .replace(/^(?:and|or|,|\.|for|per|kg)\s+/i, '')
      .replace(/\s+(?:rs|rupees|per|kg)$/i, '')
      .trim();
    const price = Number(match[2]);
    if (rawName.length >= 2 && Number.isFinite(price) && price > 0) {
      items.push({ name: titleCase(rawName), price: Math.round(price * 100) / 100 });
    }
  }
  return items;
}

export function formatDailyRateBoard(
  items: RateBoardItem[],
  lang: VaaniLang,
  locationLabel?: string
): string {
  const today = todayDateString();
  const locPart = locationLabel ? ` • ${locationLabel}` : '';
  const rows = items.map((it) => `• ${it.name}: ₹${it.price}/kg`).join('\n');

  switch (lang) {
    case 'kn-IN':
      return `📋 ಇಂದಿನ ದರ ಪಟ್ಟಿ (${today}${locPart})\n${rows}\n\nWhatsApp ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಲು ಕೆಳಗಿನ Share ಬಟನ್ ಒತ್ತಿ.`;
    case 'kn-en':
      return `📋 Indina Daily Rate Board (${today}${locPart})\n${rows}\n\nWhatsApp nalli share maadakke kelagina Share button otti.`;
    case 'te-IN':
      return `📋 నేటి రేట్ బోర్డ్ (${today}${locPart})\n${rows}\n\nWhatsApp లో షేర్ చేయడానికి కింద Share నొక్కండి.`;
    case 'ta-IN':
      return `📋 இன்றைய விலை பலகை (${today}${locPart})\n${rows}\n\nWhatsApp-இல் பகிர கீழே உள்ள Share பொத்தானை அழுத்தவும்.`;
    case 'ml-IN':
      return `📋 ഇന്നത്തെ റേറ്റ് ബോർഡ് (${today}${locPart})\n${rows}\n\nWhatsApp-ൽ ഷെയർ ചെയ്യാൻ താഴെ Share അമർത്തുക.`;
    case 'hi-IN':
      return `📋 आज का रेट बोर्ड (${today}${locPart})\n${rows}\n\nWhatsApp पर शेयर करने के लिए नीचे Share दबाएं।`;
    default:
      return `📋 Today's Daily Rate Board (${today}${locPart})\n${rows}\n\nTap Share below to forward this board directly on WhatsApp.`;
  }
}

export function formatRateBoardHint(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN':
      return 'ಇಂದಿನ ದರ ಪಟ್ಟಿ ರಚಿಸಲು ಹೀಗೆ ಹೇಳಿ: "rate board tomato 30 onion 40 banana 55"';
    case 'kn-en':
      return 'Daily Rate Board maadakke heege heli: "rate board tomato 30 onion 40 banana 55"';
    case 'te-IN':
      return 'రోజువారీ రేట్ బోర్డ్ కోసం ఇలా చెప్పండి: "rate board tomato 30 onion 40 banana 55"';
    case 'ta-IN':
      return 'இன்றைய விலை பலகை உருவாக்க இவ்வாறு சொல்லுங்கள்: "rate board tomato 30 onion 40 banana 55"';
    case 'ml-IN':
      return 'ഇന്നത്തെ റേറ്റ് ബോർഡ് തയ്യാറാക്കാൻ ഇങ്ങനെ പറയുക: "rate board tomato 30 onion 40 banana 55"';
    case 'hi-IN':
      return 'आज का रेट बोर्ड बनाने के लिए ऐसे बोलें: "rate board tomato 30 onion 40 banana 55"';
    default:
      return 'Say or type multiple item rates to build a shareable Daily Rate Board — e.g., "rate board tomato 30 onion 40 banana 55".';
  }
}
