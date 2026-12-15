import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  createFaq,
  createSession,
  deleteFaq,
  getSessionById,
  getSessionMessages,
  getSupportAnalytics,
  incrementFaqUsage,
  insertInteractionLog,
  listFaqs,
  listInteractionLogs,
  listSessions,
  setLogFeedback,
  touchSession,
  updateFaq,
  updateSessionStatus,
} from './server/db.ts';
import { generateSupportReply } from './server/gemini.ts';
import { retrieveTopFaqs } from './server/nlp.ts';
import type { NlpTokensInfo, SessionStatus } from './src/types/support.ts';

const PORT = 3000;
const VALID_SESSION_STATUSES: readonly SessionStatus[] = ['active', 'resolved', 'escalated'];

function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'kestrel-support' });
  });

  app.get('/api/sessions', (_req, res) => {
    try {
      res.json({ sessions: listSessions() });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/sessions', (req, res) => {
    try {
      const visitorName =
        typeof req.body?.visitorName === 'string' && req.body.visitorName.trim()
          ? req.body.visitorName.trim().slice(0, 80)
          : 'Guest Visitor';
      const channel =
        typeof req.body?.channel === 'string' && req.body.channel.trim()
          ? req.body.channel.trim().slice(0, 40)
          : 'Web Widget';
      const session = createSession(visitorName, channel);
      res.status(201).json({ session });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/sessions/:id/messages', (req, res) => {
    try {
      const session = getSessionById(req.params.id);
      if (!session) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }
      const messages = getSessionMessages(session.id);
      res.json({ session, messages });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/sessions/:id', (req, res) => {
    try {
      const status = req.body?.status as SessionStatus;
      if (!VALID_SESSION_STATUSES.includes(status)) {
        res.status(400).json({ error: 'Invalid session status' });
        return;
      }
      const updated = updateSessionStatus(req.params.id, status);
      if (!updated) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }
      res.json({ session: updated });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/chat', async (req, res) => {
    const started = Date.now();
    try {
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';

      if (!message) {
        res.status(400).json({ error: 'Message text is required.' });
        return;
      }
      if (message.length > 2000) {
        res.status(400).json({ error: 'Message exceeds 2,000 character limit.' });
        return;
      }

      let session = sessionId ? getSessionById(sessionId) : null;
      if (!session) {
        const visitorName =
          typeof req.body?.visitorName === 'string' && req.body.visitorName.trim()
            ? req.body.visitorName.trim().slice(0, 80)
            : 'Guest Visitor';
        session = createSession(visitorName, 'Web Widget');
      }

      const history = getSessionMessages(session.id);
      const allFaqs = listFaqs();
      const { tokens, stems, matchedFaqs } = retrieveTopFaqs(message, allFaqs, 3);

      const aiResult = await generateSupportReply({
        userMessage: message,
        history,
        matchedFaqs,
        visitorName: session.visitorName,
      });

      const responseTimeMs = Math.max(1, Date.now() - started);
      const matchedFaqIds = matchedFaqs.map((f) => f.id);
      const nlpInfo: NlpTokensInfo = {
        tokens,
        stems,
        extractedEntities: aiResult.extractedEntities,
        matchedFaqs,
        suggestedFollowUps: aiResult.suggestedFollowUps,
      };

      const log = insertInteractionLog({
        sessionId: session.id,
        userMessage: message,
        botResponse: aiResult.reply,
        detectedIntent: aiResult.intent,
        confidenceScore: aiResult.confidence,
        sentiment: aiResult.sentiment,
        matchedFaqIds,
        nlpInfo,
        responseTimeMs,
        escalated: aiResult.shouldEscalate,
      });

      if (matchedFaqIds.length > 0) {
        incrementFaqUsage(matchedFaqIds);
      }
      touchSession(session.id, aiResult.shouldEscalate);

      const refreshedSession = getSessionById(session.id)!;
      res.status(201).json({ session: refreshedSession, log });
    } catch (err) {
      const errorObj = err as Error & { statusCode?: number; status?: number };
      const status = errorObj.statusCode ?? errorObj.status ?? 500;
      const msg = errorObj.message || 'Failed to generate support response.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
    }
  });

  app.post('/api/logs/:id/feedback', (req, res) => {
    try {
      const id = Number(req.params.id);
      const feedback = req.body?.feedback;
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid log ID' });
        return;
      }
      if (feedback !== 'helpful' && feedback !== 'unhelpful') {
        res.status(400).json({ error: 'Feedback must be "helpful" or "unhelpful"' });
        return;
      }
      const updated = setLogFeedback(id, feedback);
      if (!updated) {
        res.status(404).json({ error: 'Interaction log not found' });
        return;
      }
      res.json({ log: updated });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/logs', (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const intent = typeof req.query.intent === 'string' ? req.query.intent : undefined;
      const sentiment = typeof req.query.sentiment === 'string' ? req.query.sentiment : undefined;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
      const logs = listInteractionLogs({ search, intent, sentiment, limit });
      res.json({ logs });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/logs/export', (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const intent = typeof req.query.intent === 'string' ? req.query.intent : undefined;
      const sentiment = typeof req.query.sentiment === 'string' ? req.query.sentiment : undefined;
      const logs = listInteractionLogs({ search, intent, sentiment, limit: 500 });

      const headers = [
        'Log ID',
        'Session ID',
        'Visitor',
        'Timestamp',
        'Intent',
        'Confidence',
        'Sentiment',
        'Escalated',
        'Latency (ms)',
        'Feedback',
        'User Message',
        'Bot Response',
      ];
      const rows = logs.map((l) =>
        [
          l.id,
          l.sessionId,
          l.visitorName ?? 'Guest Visitor',
          l.createdAt,
          l.detectedIntent,
          l.confidenceScore,
          l.sentiment,
          l.escalated ? 'Yes' : 'No',
          l.responseTimeMs,
          l.feedback ?? '',
          l.userMessage,
          l.botResponse,
        ]
          .map(csvEscape)
          .join(',')
      );

      const csv = [headers.map(csvEscape).join(','), ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="kestrel-interaction-logs.csv"');
      res.send(csv);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/faqs', (req, res) => {
    try {
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      res.json({ faqs: listFaqs(category, search) });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/faqs', (req, res) => {
    try {
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const answer = typeof req.body?.answer === 'string' ? req.body.answer.trim() : '';
      const keywords = typeof req.body?.keywords === 'string' ? req.body.keywords.trim() : '';

      if (!category || !question || !answer) {
        res.status(400).json({ error: 'Category, question, and answer are required.' });
        return;
      }

      const faq = createFaq({
        category: category.slice(0, 60),
        question: question.slice(0, 400),
        answer: answer.slice(0, 2000),
        keywords: keywords.slice(0, 400),
      });
      res.status(201).json({ faq });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.put('/api/faqs/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid FAQ ID' });
        return;
      }
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const answer = typeof req.body?.answer === 'string' ? req.body.answer.trim() : '';
      const keywords = typeof req.body?.keywords === 'string' ? req.body.keywords.trim() : '';

      if (!category || !question || !answer) {
        res.status(400).json({ error: 'Category, question, and answer are required.' });
        return;
      }

      const faq = updateFaq(id, {
        category: category.slice(0, 60),
        question: question.slice(0, 400),
        answer: answer.slice(0, 2000),
        keywords: keywords.slice(0, 400),
      });
      if (!faq) {
        res.status(404).json({ error: 'FAQ article not found' });
        return;
      }
      res.json({ faq });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/faqs/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid FAQ ID' });
        return;
      }
      const deleted = deleteFaq(id);
      if (!deleted) {
        res.status(404).json({ error: 'FAQ article not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/analytics', (_req, res) => {
    try {
      res.json({ analytics: getSupportAnalytics() });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kestrel Support server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
