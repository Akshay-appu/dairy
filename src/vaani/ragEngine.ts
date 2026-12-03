import schemesData from './data/schemes.json';
import guidesData from './data/farmingGuides.json';
import { KnowledgeDoc } from './types';

const allDocs: KnowledgeDoc[] = [
  ...(schemesData as KnowledgeDoc[]),
  ...(guidesData as KnowledgeDoc[]),
];

export function searchKnowledgeBase(
  query: string,
  preferredCategory?: 'scheme' | 'guide'
): KnowledgeDoc | null {
  const normalized = query.toLowerCase().trim();
  if (!normalized) return null;

  let bestDoc: KnowledgeDoc | null = null;
  let bestScore = 0;

  for (const doc of allDocs) {
    let score = 0;
    for (const kw of doc.keywords) {
      const k = kw.toLowerCase();
      if (normalized.includes(k)) {
        score += k.length > 5 ? 3 : 2;
      }
    }
    if (preferredCategory && doc.category === preferredCategory && score > 0) {
      score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestDoc = doc;
    }
  }

  return bestScore >= 2 ? bestDoc : null;
}
