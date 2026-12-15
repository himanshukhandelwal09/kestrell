import type { FaqItem, MatchedFaq } from '../src/types/support.ts';

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'by', 'can', 'could',
  'did', 'do', 'does', 'doing', 'for', 'from', 'get', 'got', 'had', 'has', 'have',
  'having', 'he', 'her', 'here', 'hers', 'him', 'his', 'how', 'i', 'if', 'in',
  'into', 'is', 'it', 'its', 'just', 'me', 'more', 'my', 'no', 'not', 'now', 'of',
  'on', 'or', 'our', 'out', 'she', 'should', 'so', 'some', 'such', 'than', 'that',
  'the', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those', 'to',
  'too', 'under', 'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where',
  'which', 'while', 'who', 'why', 'will', 'with', 'would', 'you', 'your', 'please',
  'hello', 'hi', 'hey', 'thanks', 'thank', 'help', 'need', 'want', 'know',
]);

export function stemToken(word: string): string {
  if (word.length <= 3) return word;
  let w = word;
  if (w.endsWith('ies') && w.length > 4) {
    w = `${w.slice(0, -3)}y`;
  } else if (w.endsWith('ing') && w.length > 5) {
    w = w.slice(0, -3);
  } else if (w.endsWith('tion') && w.length > 6) {
    w = w.slice(0, -4);
  } else if (w.endsWith('ment') && w.length > 6) {
    w = w.slice(0, -4);
  } else if (w.endsWith('ed') && w.length > 4) {
    w = w.slice(0, -2);
  } else if (w.endsWith('es') && w.length > 4) {
    w = w.slice(0, -2);
  } else if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) {
    w = w.slice(0, -1);
  } else if (w.endsWith('ly') && w.length > 4) {
    w = w.slice(0, -2);
  }
  return w;
}

export function preprocessText(text: string): { tokens: string[]; stems: string[] } {
  const rawTokens = text
    .toLowerCase()
    .replace(/[^a-z0-9#_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));

  const uniqueTokens: string[] = [];
  const stems: string[] = [];

  for (const token of rawTokens) {
    if (!uniqueTokens.includes(token)) {
      uniqueTokens.push(token);
    }
    stems.push(stemToken(token));
  }

  return { tokens: uniqueTokens, stems };
}

function buildWeightedTermFreq(faq: FaqItem): Map<string, number> {
  const tf = new Map<string, number>();

  const addTerms = (text: string, weight: number) => {
    const { stems } = preprocessText(text);
    for (const s of stems) {
      tf.set(s, (tf.get(s) ?? 0) + weight);
    }
  };

  addTerms(faq.question, 2.4);
  addTerms(faq.keywords, 2.0);
  addTerms(faq.category, 1.4);
  addTerms(faq.answer, 1.0);
  return tf;
}

export function retrieveTopFaqs(
  query: string,
  faqs: FaqItem[],
  topK = 3
): { tokens: string[]; stems: string[]; matchedFaqs: MatchedFaq[] } {
  const { tokens, stems } = preprocessText(query);
  if (stems.length === 0 || faqs.length === 0) {
    return { tokens, stems, matchedFaqs: [] };
  }

  const docTermFreqs = faqs.map((faq) => buildWeightedTermFreq(faq));
  const docCount = faqs.length;

  // Document frequency across FAQ corpus
  const df = new Map<string, number>();
  for (const tf of docTermFreqs) {
    for (const term of tf.keys()) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }

  const idf = (term: string): number => {
    const freq = df.get(term) ?? 0;
    return Math.log((docCount + 1) / (freq + 1)) + 1;
  };

  // Query TF-IDF vector
  const queryTf = new Map<string, number>();
  for (const s of stems) {
    queryTf.set(s, (queryTf.get(s) ?? 0) + 1);
  }

  const queryVec = new Map<string, number>();
  let queryNormSq = 0;
  for (const [term, count] of queryTf.entries()) {
    const weight = count * idf(term);
    queryVec.set(term, weight);
    queryNormSq += weight * weight;
  }
  const queryNorm = Math.sqrt(queryNormSq) || 1;

  const scored: MatchedFaq[] = [];

  for (let i = 0; i < faqs.length; i++) {
    const faq = faqs[i];
    const docTf = docTermFreqs[i];
    let dot = 0;
    let docNormSq = 0;
    const matchedTerms: string[] = [];

    for (const [term, count] of docTf.entries()) {
      const w = count * idf(term);
      docNormSq += w * w;
      const qw = queryVec.get(term);
      if (qw) {
        dot += qw * w;
        if (!matchedTerms.includes(term)) {
          matchedTerms.push(term);
        }
      }
    }

    const docNorm = Math.sqrt(docNormSq) || 1;
    const similarity = Number((dot / (queryNorm * docNorm)).toFixed(3));

    if (similarity > 0.06) {
      scored.push({
        id: faq.id,
        category: faq.category,
        question: faq.question,
        answer: faq.answer,
        similarity,
        matchedTerms,
      });
    }
  }

  scored.sort((a, b) => b.similarity - a.similarity);
  return {
    tokens,
    stems: Array.from(new Set(stems)),
    matchedFaqs: scored.slice(0, topK),
  };
}
