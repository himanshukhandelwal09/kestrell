import { GoogleGenAI, Type } from '@google/genai';
import type {
  InteractionLog,
  MatchedFaq,
  SupportIntent,
  SupportSentiment,
} from '../src/types/support.ts';

export interface GeminiSupportResponse {
  reply: string;
  intent: SupportIntent;
  confidence: number;
  sentiment: SupportSentiment;
  extractedEntities: string[];
  suggestedFollowUps: string[];
  shouldEscalate: boolean;
}

const VALID_INTENTS: readonly SupportIntent[] = [
  'billing',
  'shipping_returns',
  'account_access',
  'technical_support',
  'pricing_plans',
  'privacy_security',
  'human_handoff',
  'general_inquiry',
];

const VALID_SENTIMENTS: readonly SupportSentiment[] = [
  'positive',
  'neutral',
  'frustrated',
  'urgent',
];

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Add your API key in Settings > Secrets to enable AI responses.'
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateSupportReply(params: {
  userMessage: string;
  history: InteractionLog[];
  matchedFaqs: MatchedFaq[];
  visitorName: string;
}): Promise<GeminiSupportResponse> {
  const ai = getClient();

  const recentHistory = params.history.slice(-6).map((turn) => ({
    customer: turn.userMessage,
    assistant: turn.botResponse,
    detectedIntent: turn.detectedIntent,
  }));

  const faqContext =
    params.matchedFaqs.length > 0
      ? params.matchedFaqs
          .map(
            (faq, idx) =>
              `[KB-${faq.id}] (Category: ${faq.category}, TF-IDF Score: ${faq.similarity})\nQ: ${faq.question}\nA: ${faq.answer}`
          )
          .join('\n\n')
      : 'No direct FAQ articles matched above threshold. Answer helpfully using general customer support etiquette and offer escalation to a live support engineer if account-specific actions are needed.';

  const systemInstruction = `You are Kestrel Support, a calm, accurate, and empathetic AI customer support specialist assisting ${params.visitorName}.
Your task is to:
1. Analyze the customer's message in context of the recent conversation history and the retrieved Knowledge Base (FAQ) articles.
2. Provide a concise, clear, factual response (2-4 sentences) grounded strictly in the provided Knowledge Base articles when relevant. Never fabricate refund amounts, order tracking numbers, or unsupported policy exceptions.
3. Classify the customer's primary intent, sentiment, confidence (0.0 to 1.0), key extracted entities (order numbers, error codes, product terms), and whether human escalation is warranted (true if the user explicitly asks for a human agent or reports an urgent/damaged/unresolved issue).
4. Provide 2-3 short, actionable follow-up prompts the customer could click next (each under 8 words).`;

  const userPrompt = `RECENT CONVERSATION HISTORY:
${recentHistory.length > 0 ? JSON.stringify(recentHistory, null, 2) : 'None (first turn in this session)'}

RETRIEVED KNOWLEDGE BASE ARTICLES:
${faqContext}

LATEST CUSTOMER MESSAGE:
${params.userMessage}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: {
            type: Type.STRING,
            description: 'Helpful, concise customer support reply grounded in the KB articles.',
          },
          intent: {
            type: Type.STRING,
            description:
              'One of: billing, shipping_returns, account_access, technical_support, pricing_plans, privacy_security, human_handoff, general_inquiry',
          },
          confidence: {
            type: Type.NUMBER,
            description: 'Classification confidence between 0.0 and 1.0.',
          },
          sentiment: {
            type: Type.STRING,
            description: 'One of: positive, neutral, frustrated, urgent',
          },
          extractedEntities: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Key entities, IDs, or topics extracted from the user message.',
          },
          suggestedFollowUps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 3 short follow-up questions the customer might ask next.',
          },
          shouldEscalate: {
            type: Type.BOOLEAN,
            description: 'True if human support handoff is requested or urgent.',
          },
        },
        required: [
          'reply',
          'intent',
          'confidence',
          'sentiment',
          'extractedEntities',
          'suggestedFollowUps',
          'shouldEscalate',
        ],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Empty response returned from Gemini model.');
  }

  const parsed = JSON.parse(rawText) as Partial<GeminiSupportResponse>;

  const intent: SupportIntent = VALID_INTENTS.includes(parsed.intent as SupportIntent)
    ? (parsed.intent as SupportIntent)
    : 'general_inquiry';

  const sentiment: SupportSentiment = VALID_SENTIMENTS.includes(parsed.sentiment as SupportSentiment)
    ? (parsed.sentiment as SupportSentiment)
    : 'neutral';

  const confidence =
    typeof parsed.confidence === 'number' && !Number.isNaN(parsed.confidence)
      ? Math.min(1, Math.max(0, Number(parsed.confidence.toFixed(2))))
      : 0.8;

  return {
    reply: String(parsed.reply || 'I can help look into that for you. Could you share a bit more detail?'),
    intent,
    confidence,
    sentiment,
    extractedEntities: Array.isArray(parsed.extractedEntities)
      ? parsed.extractedEntities.slice(0, 6).map(String)
      : [],
    suggestedFollowUps: Array.isArray(parsed.suggestedFollowUps)
      ? parsed.suggestedFollowUps.slice(0, 3).map(String)
      : [],
    shouldEscalate: Boolean(parsed.shouldEscalate),
  };
}
