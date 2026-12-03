import mandiData from './data/mandiPrices.json';
import { MandiRecord, VaaniLang } from './types';

const records = mandiData as MandiRecord[];

export function lookupMandiPrices(query: string): MandiRecord[] {
  const q = query.toLowerCase();
  const matches: MandiRecord[] = [];
  for (const item of records) {
    if (item.aliases.some((alias) => q.includes(alias.toLowerCase()))) {
      matches.push(item);
    }
  }
  return matches;
}

export function lookupMandiPrice(query: string): MandiRecord | null {
  const matches = lookupMandiPrices(query);
  return matches.length > 0 ? matches[0] : null;
}

export function listSupportedCrops(): string {
  return records.map((r) => r.crop).join(', ');
}

export function formatMandiReply(record: MandiRecord, lang: VaaniLang): string {
  const perKg = Math.round(record.modalPrice / 100);
  if (lang === 'kn-IN') {
    return `${record.market} ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ${record.crop} ದರ: ಕ್ವಿಂಟಾಲ್‌ಗೆ ₹${record.modalPrice} (ಕನಿಷ್ಠ ₹${record.minPrice} - ಗರಿಷ್ಠ ₹${record.maxPrice}), ಅಂದಾಜು ಕೆ.ಜಿ ಗೆ ₹${perKg}. (${record.updatedAt})`;
  }
  if (lang === 'hi-IN') {
    return `${record.market} में ${record.crop} का भाव: ₹${record.modalPrice} प्रति क्विंटल (न्यूनतम ₹${record.minPrice} - अधिकतम ₹${record.maxPrice}), लगभग ₹${perKg} प्रति किलो। (${record.updatedAt})`;
  }
  if (lang === 'ta-IN') {
    return `${record.market} சந்தையில் ${record.crop} விலை: குவிண்டாலுக்கு ₹${record.modalPrice} (குறைந்தபட்சம் ₹${record.minPrice} - அதிகபட்சம் ₹${record.maxPrice}), கிலோவுக்கு சுமார் ₹${perKg}. (${record.updatedAt})`;
  }
  return `${record.crop} at ${record.market}: Modal price ₹${record.modalPrice} per ${record.unit} (range ₹${record.minPrice}–₹${record.maxPrice}), approx ₹${perKg}/kg. (${record.updatedAt})`;
}

export function formatMultipleMandiReplies(items: MandiRecord[], lang: VaaniLang): string {
  return items.map((item) => formatMandiReply(item, lang)).join('\n\n');
}
