export type SupportIntent =
  | 'billing'
  | 'shipping_returns'
  | 'account_access'
  | 'technical_support'
  | 'pricing_plans'
  | 'privacy_security'
  | 'human_handoff'
  | 'general_inquiry';

export type SupportSentiment = 'positive' | 'neutral' | 'frustrated' | 'urgent';

export type SessionStatus = 'active' | 'resolved' | 'escalated';

export type LogFeedback = 'helpful' | 'unhelpful' | null;

export interface FaqItem {
  id: number;
  category: string;
  question: string;
  answer: string;
  keywords: string;
  usageCount: number;
  updatedAt: string;
}

export interface MatchedFaq {
  id: number;
  category: string;
  question: string;
  answer: string;
  similarity: number;
  matchedTerms: string[];
}

export interface NlpTokensInfo {
  tokens: string[];
  stems: string[];
  extractedEntities: string[];
  matchedFaqs: MatchedFaq[];
  suggestedFollowUps: string[];
}

export interface ChatSession {
  id: string;
  visitorName: string;
  channel: string;
  status: SessionStatus;
  startedAt: string;
  lastActiveAt: string;
  messageCount: number;
  lastIntent: SupportIntent | null;
  lastSentiment: SupportSentiment | null;
  lastPreview: string | null;
}

export interface InteractionLog {
  id: number;
  sessionId: string;
  visitorName?: string;
  userMessage: string;
  botResponse: string;
  detectedIntent: SupportIntent;
  confidenceScore: number;
  sentiment: SupportSentiment;
  matchedFaqIds: number[];
  nlpInfo: NlpTokensInfo;
  responseTimeMs: number;
  feedback: LogFeedback;
  escalated: boolean;
  createdAt: string;
}

export interface SupportAnalytics {
  totalInteractions: number;
  totalSessions: number;
  resolvedSessions: number;
  escalatedCount: number;
  avgResponseTimeMs: number;
  avgConfidence: number;
  helpfulCount: number;
  unhelpfulCount: number;
  intentDistribution: Array<{ intent: string; count: number }>;
  sentimentBreakdown: Array<{ sentiment: string; count: number }>;
  topFaqs: Array<{ id: number; question: string; category: string; usageCount: number }>;
}
