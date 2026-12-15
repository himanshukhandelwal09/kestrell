import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  ChatSession,
  FaqItem,
  InteractionLog,
  LogFeedback,
  NlpTokensInfo,
  SessionStatus,
  SupportAnalytics,
  SupportIntent,
  SupportSentiment,
} from '../src/types/support.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'kestrel_support.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS faqs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    keywords TEXT NOT NULL,
    usage_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    visitor_name TEXT NOT NULL,
    channel TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    started_at TEXT NOT NULL,
    last_active_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS interaction_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    user_message TEXT NOT NULL,
    bot_response TEXT NOT NULL,
    detected_intent TEXT NOT NULL,
    confidence_score REAL NOT NULL,
    sentiment TEXT NOT NULL,
    matched_faq_ids TEXT NOT NULL,
    nlp_tokens TEXT NOT NULL,
    response_time_ms INTEGER NOT NULL,
    feedback TEXT,
    escalated INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY(session_id) REFERENCES sessions(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_logs_session ON interaction_logs(session_id);
  CREATE INDEX IF NOT EXISTS idx_logs_created ON interaction_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_logs_intent ON interaction_logs(detected_intent);
`);

function seedInitialData(): void {
  const faqCountRow = db.prepare('SELECT COUNT(*) as count FROM faqs').get() as { count: number };
  if (faqCountRow.count === 0) {
    const now = new Date().toISOString();
    const insertFaq = db.prepare(
      'INSERT INTO faqs (category, question, answer, keywords, usage_count, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );

    const initialFaqs = [
      {
        category: 'Billing & Subscriptions',
        question: 'How do I request a refund or dispute a duplicate charge?',
        answer:
          'You can request a full refund within 30 days of your billing date from Settings > Billing > Invoices. Duplicate charges are automatically reversed within 3 to 5 business days; if a charge remains posted after 5 days, provide your invoice number and our billing specialists will issue an immediate credit.',
        keywords: 'refund, duplicate charge, invoice, billing, credit, money back, overcharged',
        usageCount: 18,
      },
      {
        category: 'Billing & Subscriptions',
        question: 'Can I switch between monthly and annual billing plans?',
        answer:
          'Yes. Upgrading from monthly to annual billing applies an immediate prorated credit for the remaining days of your current cycle and locks in a 20% annual discount. Downgrades take effect at the end of your current billing period.',
        keywords: 'monthly, annual, plan, upgrade, downgrade, prorated, discount, subscription',
        usageCount: 11,
      },
      {
        category: 'Account & Security',
        question: 'How do I reset my password or recover two-factor authentication (2FA)?',
        answer:
          'Select "Forgot password" on the sign-in screen to receive a single-use reset link valid for 15 minutes. If you lost access to your 2FA authenticator device, enter one of your 8-digit recovery codes or contact support with account verification to reset 2FA.',
        keywords: 'password, reset, 2fa, two-factor, locked out, login, authenticator, recovery code',
        usageCount: 24,
      },
      {
        category: 'Account & Security',
        question: 'How do I export or delete my personal data under GDPR or CCPA?',
        answer:
          'Navigate to Account > Privacy & Data to download a complete JSON archive of your profile and activity logs. Permanent account deletion requests are processed within 72 hours after email confirmation.',
        keywords: 'gdpr, ccpa, privacy, export data, delete account, personal data, compliance',
        usageCount: 7,
      },
      {
        category: 'Shipping & Returns',
        question: 'What is your return policy and how do I track a shipment?',
        answer:
          'Standard orders ship within 24 business hours with live carrier tracking sent via email and accessible in Orders > Track Package. Unused items may be returned within 30 days using the prepaid return label generated in your order portal.',
        keywords: 'shipping, track, tracking number, delivery, return, label, package, order',
        usageCount: 19,
      },
      {
        category: 'Shipping & Returns',
        question: 'My package arrived damaged or is missing items — what should I do?',
        answer:
          'Report damaged or missing items within 7 days of delivery with your order ID and a photo of the packaging. We ship replacement items via express courier at zero cost or process an instant refund.',
        keywords: 'damaged, broken, missing item, wrong item, replacement, express, courier',
        usageCount: 9,
      },
      {
        category: 'Technical Support',
        question: 'Why am I seeing an API rate limit or 429 error in my integration?',
        answer:
          'Standard workspaces allow 120 requests per minute per API key. Implement exponential backoff starting at 1 second when receiving HTTP 429, or upgrade to the Scale tier for 1,000 requests per minute and burst queuing.',
        keywords: '429, rate limit, api, integration, webhook, error, timeout, quota',
        usageCount: 14,
      },
      {
        category: 'Technical Support',
        question: 'How do I configure Single Sign-On (SAML SSO) for my team?',
        answer:
          'SAML 2.0 SSO is available on Team and Enterprise plans. In Workspace Settings > Security, upload your Identity Provider XML metadata (Okta, Azure AD, or Google Workspace) and copy the ACS URL and Entity ID back into your IdP.',
        keywords: 'sso, saml, okta, azure ad, enterprise, identity provider, login, workspace',
        usageCount: 6,
      },
      {
        category: 'Pricing & Plans',
        question: 'What is included in the Team plan versus the Enterprise plan?',
        answer:
          'The Team plan ($29/seat/month) includes unlimited projects, shared analytics, and 24-hour email support. Enterprise adds SAML SSO, dedicated Slack escalation, custom data retention, and a 99.95% uptime SLA.',
        keywords: 'pricing, team plan, enterprise, cost, seats, sla, uptime, comparison',
        usageCount: 15,
      },
      {
        category: 'Human Support & SLA',
        question: 'When are live support agents available and how do escalations work?',
        answer:
          'Automated assistant coverage runs 24/7. Live support engineers respond Monday through Friday, 6:00 AM to 8:00 PM PT, and within 30 minutes for urgent P1 production incidents on Enterprise plans.',
        keywords: 'human, agent, live support, hours, escalate, talk to person, sla, representative',
        usageCount: 12,
      },
    ];

    for (const faq of initialFaqs) {
      insertFaq.run(faq.category, faq.question, faq.answer, faq.keywords, faq.usageCount, now);
    }
  }

  const sessionCountRow = db.prepare('SELECT COUNT(*) as count FROM sessions').get() as { count: number };
  if (sessionCountRow.count === 0) {
    const t1 = new Date(Date.now() - 1000 * 60 * 145).toISOString();
    const t2 = new Date(Date.now() - 1000 * 60 * 92).toISOString();
    const t3 = new Date(Date.now() - 1000 * 60 * 38).toISOString();
    const t4 = new Date(Date.now() - 1000 * 60 * 12).toISOString();

    const insertSession = db.prepare(
      'INSERT INTO sessions (id, visitor_name, channel, status, started_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertSession.run('sess_aurora_101', 'Elena Rostova', 'Web Widget', 'resolved', t1, t1);
    insertSession.run('sess_aurora_102', 'Marcus Vance', 'Help Portal', 'resolved', t2, t2);
    insertSession.run('sess_aurora_103', 'Priya Nair', 'Web Widget', 'escalated', t3, t3);
    insertSession.run('sess_aurora_104', 'David Chen', 'API Docs', 'active', t4, t4);

    const insertLog = db.prepare(`
      INSERT INTO interaction_logs (
        session_id, user_message, bot_response, detected_intent, confidence_score,
        sentiment, matched_faq_ids, nlp_tokens, response_time_ms, feedback, escalated, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertLog.run(
      'sess_aurora_101',
      'I was billed twice for invoice #INV-8821 this morning. How can I get a refund?',
      'Duplicate charges are automatically reversed within 3 to 5 business days. Because you noticed this on invoice #INV-8821 today, you can also open Settings > Billing > Invoices to submit an immediate refund request—or reply here if the second charge is still pending after 5 business days so a billing specialist can credit it manually.',
      'billing',
      0.94,
      'frustrated',
      JSON.stringify([1]),
      JSON.stringify({
        tokens: ['billed', 'twice', 'invoice', 'inv-8821', 'morning', 'refund'],
        stems: ['bill', 'twice', 'invoic', 'inv-8821', 'morn', 'refund'],
        extractedEntities: ['invoice #INV-8821', 'duplicate charge', 'refund'],
        matchedFaqs: [
          {
            id: 1,
            category: 'Billing & Subscriptions',
            question: 'How do I request a refund or dispute a duplicate charge?',
            answer: 'You can request a full refund within 30 days of your billing date...',
            similarity: 0.78,
            matchedTerms: ['refund', 'invoice', 'bill'],
          },
        ],
        suggestedFollowUps: [
          'Check invoice #INV-8821 status',
          'Switch to annual billing for 20% off',
        ],
      } satisfies NlpTokensInfo),
      642,
      'helpful',
      0,
      t1
    );

    insertLog.run(
      'sess_aurora_102',
      'Lost my phone with my 2FA app and now I cannot sign into my account.',
      'If you still have one of your 8-digit backup recovery codes, you can enter it on the verification screen to regain access right away. If not, please share your account email so we can verify your identity and initiate a 2FA reset.',
      'account_access',
      0.91,
      'neutral',
      JSON.stringify([3]),
      JSON.stringify({
        tokens: ['lost', 'phone', '2fa', 'app', 'sign', 'account'],
        stems: ['lost', 'phone', '2fa', 'app', 'sign', 'account'],
        extractedEntities: ['2FA app', 'account access'],
        matchedFaqs: [
          {
            id: 3,
            category: 'Account & Security',
            question: 'How do I reset my password or recover two-factor authentication (2FA)?',
            answer: 'Select "Forgot password" on the sign-in screen...',
            similarity: 0.72,
            matchedTerms: ['2fa', 'account'],
          },
        ],
        suggestedFollowUps: [
          'Where are backup recovery codes stored?',
          'Request a manual 2FA reset',
        ],
      } satisfies NlpTokensInfo),
      589,
      'helpful',
      0,
      t2
    );

    insertLog.run(
      'sess_aurora_103',
      'My order #ORD-4490 arrived with a cracked housing and I need a replacement shipped today by a human agent.',
      'I am sorry to hear order #ORD-4490 arrived damaged. Under our replacement policy, damaged deliveries qualify for a zero-cost express replacement when reported within 7 days. I have flagged this conversation for an engineer and live support specialist to expedite your replacement dispatch.',
      'shipping_returns',
      0.89,
      'urgent',
      JSON.stringify([6, 10]),
      JSON.stringify({
        tokens: ['order', 'ord-4490', 'arrived', 'cracked', 'housing', 'replacement', 'human', 'agent'],
        stems: ['order', 'ord-4490', 'arriv', 'crack', 'hous', 'replac', 'human', 'agent'],
        extractedEntities: ['order #ORD-4490', 'damaged delivery', 'human agent'],
        matchedFaqs: [
          {
            id: 6,
            category: 'Shipping & Returns',
            question: 'My package arrived damaged or is missing items — what should I do?',
            answer: 'Report damaged or missing items within 7 days of delivery...',
            similarity: 0.69,
            matchedTerms: ['order', 'replac'],
          },
        ],
        suggestedFollowUps: [
          'Upload a photo of the damaged packaging',
          'Confirm express shipping address',
        ],
      } satisfies NlpTokensInfo),
      714,
      null,
      1,
      t3
    );

    insertLog.run(
      'sess_aurora_104',
      'Our webhook script keeps getting HTTP 429 rate limit errors during nightly sync.',
      'Standard workspaces permit 120 API requests per minute per key. Adding exponential backoff starting at 1 second prevents dropped syncs on bursts, or upgrading to the Scale tier raises your sustained ceiling to 1,000 requests per minute.',
      'technical_support',
      0.96,
      'neutral',
      JSON.stringify([7]),
      JSON.stringify({
        tokens: ['webhook', 'script', 'http', '429', 'rate', 'limit', 'errors', 'nightly', 'sync'],
        stems: ['webhook', 'script', 'http', '429', 'rate', 'limit', 'error', 'night', 'sync'],
        extractedEntities: ['HTTP 429', 'rate limit', 'webhook sync'],
        matchedFaqs: [
          {
            id: 7,
            category: 'Technical Support',
            question: 'Why am I seeing an API rate limit or 429 error in my integration?',
            answer: 'Standard workspaces allow 120 requests per minute per API key...',
            similarity: 0.84,
            matchedTerms: ['webhook', '429', 'rate', 'limit', 'error'],
          },
        ],
        suggestedFollowUps: [
          'Compare Team vs Enterprise API limits',
          'Recommended retry-after header handling',
        ],
      } satisfies NlpTokensInfo),
      512,
      'helpful',
      0,
      t4
    );
  }
}

seedInitialData();

function mapFaqRow(row: Record<string, unknown>): FaqItem {
  return {
    id: Number(row.id),
    category: String(row.category),
    question: String(row.question),
    answer: String(row.answer),
    keywords: String(row.keywords),
    usageCount: Number(row.usage_count),
    updatedAt: String(row.updated_at),
  };
}

function mapLogRow(row: Record<string, unknown>): InteractionLog {
  let matchedFaqIds: number[] = [];
  let nlpInfo: NlpTokensInfo = {
    tokens: [],
    stems: [],
    extractedEntities: [],
    matchedFaqs: [],
    suggestedFollowUps: [],
  };
  try {
    matchedFaqIds = JSON.parse(String(row.matched_faq_ids));
  } catch {
    matchedFaqIds = [];
  }
  try {
    nlpInfo = JSON.parse(String(row.nlp_tokens));
  } catch {
    // fallback empty
  }

  return {
    id: Number(row.id),
    sessionId: String(row.session_id),
    visitorName: row.visitor_name ? String(row.visitor_name) : undefined,
    userMessage: String(row.user_message),
    botResponse: String(row.bot_response),
    detectedIntent: String(row.detected_intent) as SupportIntent,
    confidenceScore: Number(row.confidence_score),
    sentiment: String(row.sentiment) as SupportSentiment,
    matchedFaqIds,
    nlpInfo,
    responseTimeMs: Number(row.response_time_ms),
    feedback: (row.feedback ? String(row.feedback) : null) as LogFeedback,
    escalated: Number(row.escalated) === 1,
    createdAt: String(row.created_at),
  };
}

export function listFaqs(category?: string, search?: string): FaqItem[] {
  const conditions: string[] = [];
  const params: string[] = [];

  if (category && category !== 'All') {
    conditions.push('category = ?');
    params.push(category);
  }
  if (search && search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push('(question LIKE ? OR answer LIKE ? OR keywords LIKE ? OR category LIKE ?)');
    params.push(q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM faqs ${whereClause} ORDER BY usage_count DESC, id ASC`)
    .all(...params);
  return rows.map(mapFaqRow);
}

export function getFaqById(id: number): FaqItem | null {
  const row = db.prepare('SELECT * FROM faqs WHERE id = ?').get(id);
  return row ? mapFaqRow(row) : null;
}

export function createFaq(input: {
  category: string;
  question: string;
  answer: string;
  keywords: string;
}): FaqItem {
  const now = new Date().toISOString();
  const res = db
    .prepare(
      'INSERT INTO faqs (category, question, answer, keywords, usage_count, updated_at) VALUES (?, ?, ?, ?, 0, ?)'
    )
    .run(input.category.trim(), input.question.trim(), input.answer.trim(), input.keywords.trim(), now);
  return getFaqById(Number(res.lastInsertRowid))!;
}

export function updateFaq(
  id: number,
  input: { category: string; question: string; answer: string; keywords: string }
): FaqItem | null {
  const now = new Date().toISOString();
  const res = db
    .prepare(
      'UPDATE faqs SET category = ?, question = ?, answer = ?, keywords = ?, updated_at = ? WHERE id = ?'
    )
    .run(input.category.trim(), input.question.trim(), input.answer.trim(), input.keywords.trim(), now, id);
  if (Number(res.changes) === 0) return null;
  return getFaqById(id);
}

export function deleteFaq(id: number): boolean {
  const res = db.prepare('DELETE FROM faqs WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function incrementFaqUsage(faqIds: number[]): void {
  const stmt = db.prepare('UPDATE faqs SET usage_count = usage_count + 1 WHERE id = ?');
  for (const id of faqIds) {
    stmt.run(id);
  }
}

export function listSessions(): ChatSession[] {
  const rows = db
    .prepare(
      `
      SELECT
        s.*,
        (SELECT COUNT(*) FROM interaction_logs l WHERE l.session_id = s.id) as message_count,
        (SELECT l.detected_intent FROM interaction_logs l WHERE l.session_id = s.id ORDER BY l.id DESC LIMIT 1) as last_intent,
        (SELECT l.sentiment FROM interaction_logs l WHERE l.session_id = s.id ORDER BY l.id DESC LIMIT 1) as last_sentiment,
        (SELECT l.user_message FROM interaction_logs l WHERE l.session_id = s.id ORDER BY l.id DESC LIMIT 1) as last_preview
      FROM sessions s
      ORDER BY s.last_active_at DESC
    `
    )
    .all();

  return rows.map((row) => ({
    id: String(row.id),
    visitorName: String(row.visitor_name),
    channel: String(row.channel),
    status: String(row.status) as SessionStatus,
    startedAt: String(row.started_at),
    lastActiveAt: String(row.last_active_at),
    messageCount: Number(row.message_count ?? 0),
    lastIntent: row.last_intent ? (String(row.last_intent) as SupportIntent) : null,
    lastSentiment: row.last_sentiment ? (String(row.last_sentiment) as SupportSentiment) : null,
    lastPreview: row.last_preview ? String(row.last_preview) : null,
  }));
}

export function getSessionById(id: string): ChatSession | null {
  const row = db
    .prepare(
      `
      SELECT
        s.*,
        (SELECT COUNT(*) FROM interaction_logs l WHERE l.session_id = s.id) as message_count,
        (SELECT l.detected_intent FROM interaction_logs l WHERE l.session_id = s.id ORDER BY l.id DESC LIMIT 1) as last_intent,
        (SELECT l.sentiment FROM interaction_logs l WHERE l.session_id = s.id ORDER BY l.id DESC LIMIT 1) as last_sentiment,
        (SELECT l.user_message FROM interaction_logs l WHERE l.session_id = s.id ORDER BY l.id DESC LIMIT 1) as last_preview
      FROM sessions s
      WHERE s.id = ?
    `
    )
    .get(id);

  if (!row) return null;
  return {
    id: String(row.id),
    visitorName: String(row.visitor_name),
    channel: String(row.channel),
    status: String(row.status) as SessionStatus,
    startedAt: String(row.started_at),
    lastActiveAt: String(row.last_active_at),
    messageCount: Number(row.message_count ?? 0),
    lastIntent: row.last_intent ? (String(row.last_intent) as SupportIntent) : null,
    lastSentiment: row.last_sentiment ? (String(row.last_sentiment) as SupportSentiment) : null,
    lastPreview: row.last_preview ? String(row.last_preview) : null,
  };
}

export function createSession(visitorName: string, channel = 'Web Widget'): ChatSession {
  const id = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO sessions (id, visitor_name, channel, status, started_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, visitorName.trim() || 'Guest Visitor', channel.trim() || 'Web Widget', 'active', now, now);
  return getSessionById(id)!;
}

export function updateSessionStatus(id: string, status: SessionStatus): ChatSession | null {
  const now = new Date().toISOString();
  const res = db
    .prepare('UPDATE sessions SET status = ?, last_active_at = ? WHERE id = ?')
    .run(status, now, id);
  if (Number(res.changes) === 0) return null;
  return getSessionById(id);
}

export function touchSession(id: string, escalated: boolean): void {
  const now = new Date().toISOString();
  if (escalated) {
    db.prepare('UPDATE sessions SET status = ?, last_active_at = ? WHERE id = ?').run('escalated', now, id);
  } else {
    db.prepare('UPDATE sessions SET last_active_at = ? WHERE id = ?').run(now, id);
  }
}

export function getSessionMessages(sessionId: string): InteractionLog[] {
  const rows = db
    .prepare('SELECT * FROM interaction_logs WHERE session_id = ? ORDER BY id ASC')
    .all(sessionId);
  return rows.map(mapLogRow);
}

export function insertInteractionLog(entry: {
  sessionId: string;
  userMessage: string;
  botResponse: string;
  detectedIntent: SupportIntent;
  confidenceScore: number;
  sentiment: SupportSentiment;
  matchedFaqIds: number[];
  nlpInfo: NlpTokensInfo;
  responseTimeMs: number;
  escalated: boolean;
}): InteractionLog {
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `
      INSERT INTO interaction_logs (
        session_id, user_message, bot_response, detected_intent, confidence_score,
        sentiment, matched_faq_ids, nlp_tokens, response_time_ms, escalated, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      entry.sessionId,
      entry.userMessage,
      entry.botResponse,
      entry.detectedIntent,
      entry.confidenceScore,
      entry.sentiment,
      JSON.stringify(entry.matchedFaqIds),
      JSON.stringify(entry.nlpInfo),
      entry.responseTimeMs,
      entry.escalated ? 1 : 0,
      now
    );

  const row = db.prepare('SELECT * FROM interaction_logs WHERE id = ?').get(Number(res.lastInsertRowid))!;
  return mapLogRow(row);
}

export function setLogFeedback(id: number, feedback: 'helpful' | 'unhelpful'): InteractionLog | null {
  const res = db.prepare('UPDATE interaction_logs SET feedback = ? WHERE id = ?').run(feedback, id);
  if (Number(res.changes) === 0) return null;
  const row = db
    .prepare(
      `SELECT l.*, s.visitor_name FROM interaction_logs l LEFT JOIN sessions s ON s.id = l.session_id WHERE l.id = ?`
    )
    .get(id);
  return row ? mapLogRow(row) : null;
}

export function listInteractionLogs(filters: {
  search?: string;
  intent?: string;
  sentiment?: string;
  limit?: number;
}): InteractionLog[] {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (filters.intent && filters.intent !== 'all') {
    conditions.push('l.detected_intent = ?');
    params.push(filters.intent);
  }
  if (filters.sentiment && filters.sentiment !== 'all') {
    conditions.push('l.sentiment = ?');
    params.push(filters.sentiment);
  }
  if (filters.search && filters.search.trim()) {
    const q = `%${filters.search.trim()}%`;
    conditions.push('(l.user_message LIKE ? OR l.bot_response LIKE ? OR s.visitor_name LIKE ?)');
    params.push(q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Math.min(Math.max(filters.limit ?? 100, 1), 500);
  params.push(safeLimit);

  const rows = db
    .prepare(
      `
      SELECT l.*, s.visitor_name
      FROM interaction_logs l
      LEFT JOIN sessions s ON s.id = l.session_id
      ${whereClause}
      ORDER BY l.id DESC
      LIMIT ?
    `
    )
    .all(...params);

  return rows.map(mapLogRow);
}

export function getSupportAnalytics(): SupportAnalytics {
  const totals = db
    .prepare(
      `
      SELECT
        COUNT(*) as total_interactions,
        COALESCE(AVG(response_time_ms), 0) as avg_response_time_ms,
        COALESCE(AVG(confidence_score), 0) as avg_confidence,
        SUM(CASE WHEN escalated = 1 THEN 1 ELSE 0 END) as escalated_count,
        SUM(CASE WHEN feedback = 'helpful' THEN 1 ELSE 0 END) as helpful_count,
        SUM(CASE WHEN feedback = 'unhelpful' THEN 1 ELSE 0 END) as unhelpful_count
      FROM interaction_logs
    `
    )
    .get() as Record<string, number>;

  const sessionStats = db
    .prepare(
      `
      SELECT
        COUNT(*) as total_sessions,
        SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved_sessions
      FROM sessions
    `
    )
    .get() as Record<string, number>;

  const intentRows = db
    .prepare(
      `SELECT detected_intent as intent, COUNT(*) as count FROM interaction_logs GROUP BY detected_intent ORDER BY count DESC`
    )
    .all();

  const sentimentRows = db
    .prepare(
      `SELECT sentiment, COUNT(*) as count FROM interaction_logs GROUP BY sentiment ORDER BY count DESC`
    )
    .all();

  const topFaqRows = db
    .prepare(
      `SELECT id, question, category, usage_count FROM faqs ORDER BY usage_count DESC LIMIT 5`
    )
    .all();

  return {
    totalInteractions: Number(totals.total_interactions ?? 0),
    totalSessions: Number(sessionStats.total_sessions ?? 0),
    resolvedSessions: Number(sessionStats.resolved_sessions ?? 0),
    escalatedCount: Number(totals.escalated_count ?? 0),
    avgResponseTimeMs: Math.round(Number(totals.avg_response_time_ms ?? 0)),
    avgConfidence: Number(Number(totals.avg_confidence ?? 0).toFixed(2)),
    helpfulCount: Number(totals.helpful_count ?? 0),
    unhelpfulCount: Number(totals.unhelpful_count ?? 0),
    intentDistribution: intentRows.map((r) => ({
      intent: String(r.intent),
      count: Number(r.count),
    })),
    sentimentBreakdown: sentimentRows.map((r) => ({
      sentiment: String(r.sentiment),
      count: Number(r.count),
    })),
    topFaqs: topFaqRows.map((r) => ({
      id: Number(r.id),
      question: String(r.question),
      category: String(r.category),
      usageCount: Number(r.usage_count),
    })),
  };
}
