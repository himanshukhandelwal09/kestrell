import type { SessionStatus, SupportIntent, SupportSentiment } from '../types/support';

export const INTENT_LABELS: Record<SupportIntent, string> = {
  billing: 'Billing & Refunds',
  shipping_returns: 'Shipping & Returns',
  account_access: 'Account & 2FA',
  technical_support: 'Technical & API',
  pricing_plans: 'Pricing & Plans',
  privacy_security: 'Privacy & Data',
  human_handoff: 'Human Escalation',
  general_inquiry: 'General Inquiry',
};

export const SENTIMENT_LABELS: Record<SupportSentiment, string> = {
  positive: 'Positive',
  neutral: 'Neutral',
  frustrated: 'Frustrated',
  urgent: 'Urgent',
};

export const STATUS_LABELS: Record<SessionStatus, string> = {
  active: 'Active',
  resolved: 'Resolved',
  escalated: 'Escalated',
};

export function formatIntent(intent: string): string {
  return INTENT_LABELS[intent as SupportIntent] ?? intent.replace(/_/g, ' ');
}

export function formatSentiment(sentiment: string): string {
  return SENTIMENT_LABELS[sentiment as SupportSentiment] ?? sentiment;
}

export function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
