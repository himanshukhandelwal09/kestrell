import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  MessageSquare,
  Plus,
  Send,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type { ChatSession, InteractionLog, SessionStatus } from '../types/support';
import { formatIntent, formatSentiment, formatTimeShort, STATUS_LABELS } from '../lib/format';

interface ChatWorkspaceProps {
  sessions: ChatSession[];
  activeSession: ChatSession | null;
  messages: InteractionLog[];
  loadingSessions: boolean;
  loadingMessages: boolean;
  sending: boolean;
  errorMessage: string | null;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: (visitorName: string) => Promise<void>;
  onSendMessage: (text: string) => Promise<void>;
  onUpdateStatus: (sessionId: string, status: SessionStatus) => Promise<void>;
  onFeedback: (logId: number, feedback: 'helpful' | 'unhelpful') => Promise<void>;
  onNavigateKnowledgeBase: () => void;
}

const STARTER_PROMPTS = [
  'I was billed twice for my monthly subscription. How do I get a refund?',
  'I lost my phone with my 2FA authenticator app and cannot log in.',
  'Why is our webhook integration returning HTTP 429 rate limit errors?',
  'My order arrived with a cracked housing and I need a replacement.',
];

export function ChatWorkspace({
  sessions,
  activeSession,
  messages,
  loadingSessions,
  loadingMessages,
  sending,
  errorMessage,
  onSelectSession,
  onCreateSession,
  onSendMessage,
  onUpdateStatus,
  onFeedback,
  onNavigateKnowledgeBase,
}: ChatWorkspaceProps) {
  const [draft, setDraft] = useState('');
  const [selectedTurnId, setSelectedTurnId] = useState<number | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [visitorNameInput, setVisitorNameInput] = useState('');
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const inspectedTurn =
    messages.find((m) => m.id === selectedTurnId) ??
    (messages.length > 0 ? messages[messages.length - 1] : null);

  useEffect(() => {
    setSelectedTurnId(null);
  }, [activeSession?.id]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setDraft('');
    await onSendMessage(trimmed);
  };

  const handleCreateVisitorSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = visitorNameInput.trim() || 'Guest Visitor';
    setVisitorNameInput('');
    setCreatingNew(false);
    await onCreateSession(name);
  };

  const latestFollowUps =
    messages.length > 0 ? messages[messages.length - 1].nlpInfo.suggestedFollowUps : [];

  return (
    <div className="flex flex-1 min-h-0 flex-col lg:flex-row bg-white">
      {/* Left column: Session list */}
      <aside className="w-full lg:w-68 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-0 bg-slate-50/50">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Conversations</h2>
          <button
            type="button"
            onClick={() => setCreatingNew((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 px-2 py-1 rounded hover:bg-teal-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        </div>

        {creatingNew && (
          <form
            onSubmit={handleCreateVisitorSession}
            className="p-3 border-b border-slate-200 bg-white space-y-2"
          >
            <label htmlFor="visitor-name-input" className="block text-xs font-medium text-slate-700">
              Customer name
            </label>
            <input
              id="visitor-name-input"
              type="text"
              value={visitorNameInput}
              onChange={(e) => setVisitorNameInput(e.target.value)}
              placeholder="e.g. Jordan Patel"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              autoFocus
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreatingNew(false)}
                className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 cursor-pointer"
              >
                Start
              </button>
            </div>
          </form>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70 max-h-56 lg:max-h-none">
          {loadingSessions ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="space-y-1.5 animate-pulse">
                  <div className="h-3.5 w-28 bg-slate-200 rounded" />
                  <div className="h-3 w-44 bg-slate-100 rounded" />
                </div>
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No conversations recorded yet. Start a new conversation to test the chatbot.
            </div>
          ) : (
            sessions.map((session) => {
              const isSelected = activeSession?.id === session.id;
              return (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => onSelectSession(session.id)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-white border-r-2 border-r-teal-700'
                      : 'hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {session.visitorName}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                      {formatTimeShort(session.lastActiveAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 truncate">
                    {session.lastPreview || 'New conversation ready'}
                  </p>
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                    <span
                      className={
                        session.status === 'resolved'
                          ? 'text-emerald-700 font-medium'
                          : session.status === 'escalated'
                          ? 'text-amber-700 font-medium'
                          : 'text-teal-700 font-medium'
                      }
                    >
                      {STATUS_LABELS[session.status]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {session.messageCount} {session.messageCount === 1 ? 'turn' : 'turns'}
                    </span>
                    {session.lastIntent && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{formatIntent(session.lastIntent)}</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Center column: Conversation thread */}
      <section className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Session thread header */}
        <div className="px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/src/assets/images/avatar_support_lead_1797333404100.jpg"
              alt="Sarah Jenkins, Customer Support Lead"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  {activeSession ? activeSession.visitorName : 'Select a conversation'}
                </h3>
                {activeSession && (
                  <span className="text-xs text-slate-500 whitespace-nowrap">
                    via {activeSession.channel}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate">
                Contextual NLP Retrieval &amp; Grounded Support Assistant
              </p>
            </div>
          </div>

          {activeSession && (
            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 mr-1">
                {activeSession.status === 'resolved' && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                )}
                {activeSession.status === 'escalated' && (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                )}
                {activeSession.status === 'active' && (
                  <MessageSquare className="w-3.5 h-3.5 text-teal-700" />
                )}
                {STATUS_LABELS[activeSession.status]}
              </span>

              {activeSession.status !== 'resolved' && (
                <button
                  type="button"
                  onClick={() => onUpdateStatus(activeSession.id, 'resolved')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Mark Resolved
                </button>
              )}
              {activeSession.status !== 'escalated' && (
                <button
                  type="button"
                  onClick={() => onUpdateStatus(activeSession.id, 'escalated')}
                  className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Escalate
                </button>
              )}
              {activeSession.status !== 'active' && (
                <button
                  type="button"
                  onClick={() => onUpdateStatus(activeSession.id, 'active')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Reopen
                </button>
              )}
            </div>
          )}
        </div>

        {/* Messages stream */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 bg-slate-50/40">
          {loadingMessages ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div key={i} className="space-y-2 animate-pulse">
                  <div className="ml-auto h-10 w-64 bg-slate-200 rounded-lg" />
                  <div className="h-20 w-96 max-w-full bg-white border border-slate-200 rounded-lg" />
                </div>
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-xl mx-auto py-8">
              <h4 className="text-base font-semibold text-slate-900">
                Ask a customer support question
              </h4>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Every message runs through the NLP preprocessing pipeline, retrieves matching FAQ
                articles from SQLite via TF-IDF similarity, generates a contextual response, and
                records a full interaction log.
              </p>
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => onSendMessage(prompt)}
                    className="text-left p-3.5 text-xs leading-relaxed text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-teal-600 hover:text-slate-900 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((turn) => {
              const isInspected = inspectedTurn?.id === turn.id;
              return (
                <div key={turn.id} className="space-y-4">
                  {/* Customer message */}
                  <div className="flex justify-end">
                    <div className="max-w-xl bg-slate-900 text-white px-4 py-3 rounded-lg text-sm leading-relaxed">
                      <p>{turn.userMessage}</p>
                      <div className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-400 text-right">
                        {formatTimeShort(turn.createdAt)}
                      </div>
                    </div>
                  </div>

                  {/* Assistant response */}
                  <div className="flex justify-start">
                    <div
                      onClick={() => setSelectedTurnId(turn.id)}
                      className={`max-w-2xl w-full bg-white border rounded-lg p-4 transition-colors cursor-pointer ${
                        isInspected
                          ? 'border-teal-600 ring-1 ring-teal-600/20'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                        {turn.botResponse}
                      </p>

                      {turn.escalated && (
                        <div className="mt-3 flex items-center gap-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>Flagged for human support escalation in SQLite session log.</span>
                        </div>
                      )}

                      {turn.nlpInfo.matchedFaqs.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="font-medium text-slate-700">Grounded KB:</span>
                          {turn.nlpInfo.matchedFaqs.map((faq) => (
                            <button
                              key={faq.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onNavigateKnowledgeBase();
                              }}
                              className="inline-flex items-center gap-0.5 text-teal-700 hover:text-teal-900 hover:underline cursor-pointer"
                            >
                              <span>KB-{faq.id}</span>
                              <span className="font-mono tabular-nums text-slate-500">
                                ({Math.round(faq.similarity * 100)}%)
                              </span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-medium text-slate-700">
                            {formatIntent(turn.detectedIntent)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {Math.round(turn.confidenceScore * 100)}% conf
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatSentiment(turn.sentiment)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{turn.responseTimeMs} ms</span>
                        </div>

                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            aria-label="Mark helpful"
                            onClick={() => onFeedback(turn.id, 'helpful')}
                            className={`p-1.5 rounded transition-colors cursor-pointer ${
                              turn.feedback === 'helpful'
                                ? 'text-emerald-700 bg-emerald-50'
                                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Mark unhelpful"
                            onClick={() => onFeedback(turn.id, 'unhelpful')}
                            className={`p-1.5 rounded transition-colors cursor-pointer ${
                              turn.feedback === 'unhelpful'
                                ? 'text-rose-700 bg-rose-50'
                                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="max-w-md bg-white border border-slate-200 rounded-lg px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-teal-700 animate-spin" />
                <span>Running NLP retrieval and generating contextual response...</span>
              </div>
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        {/* Suggested follow-ups & composer */}
        <div className="border-t border-slate-200 bg-white px-6 py-4 space-y-3">
          {errorMessage && (
            <div className="flex items-start gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-md px-3 py-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {latestFollowUps.length > 0 && !sending && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">Follow-ups:</span>
              {latestFollowUps.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onSendMessage(q)}
                  className="text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-end gap-3">
            <div className="flex-1">
              <label htmlFor="chat-composer" className="sr-only">
                Customer support message
              </label>
              <textarea
                id="chat-composer"
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmit(e);
                  }
                }}
                placeholder="Type a customer inquiry to test contextual NLP classification and FAQ retrieval..."
                className="w-full resize-none px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      </section>

      {/* Right column: NLP Pipeline Inspector */}
      <aside className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 bg-slate-50/50 flex flex-col min-h-0">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">NLP Pipeline Inspector</h2>
          {inspectedTurn && (
            <span className="text-xs font-mono tabular-nums text-slate-500">
              Log #{inspectedTurn.id}
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {!inspectedTurn ? (
            <div className="text-xs text-slate-500 leading-relaxed py-6">
              Send a message or select any assistant reply in the thread to inspect its tokenized
              stems, intent classification, sentiment score, and TF-IDF FAQ matches.
            </div>
          ) : (
            <>
              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-2">
                  Classification &amp; Telemetry
                </h3>
                <dl className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white text-xs">
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-slate-500">Intent</dt>
                    <dd className="font-medium text-slate-900">
                      {formatIntent(inspectedTurn.detectedIntent)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-slate-500">Confidence</dt>
                    <dd className="font-mono tabular-nums font-medium text-slate-900">
                      {Math.round(inspectedTurn.confidenceScore * 100)}%
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-slate-500">Sentiment</dt>
                    <dd
                      className={`font-medium ${
                        inspectedTurn.sentiment === 'urgent'
                          ? 'text-rose-700'
                          : inspectedTurn.sentiment === 'frustrated'
                          ? 'text-amber-700'
                          : inspectedTurn.sentiment === 'positive'
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {formatSentiment(inspectedTurn.sentiment)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-slate-500">Latency</dt>
                    <dd className="font-mono tabular-nums text-slate-900">
                      {inspectedTurn.responseTimeMs} ms
                    </dd>
                  </div>
                </dl>
              </div>

              {inspectedTurn.nlpInfo.extractedEntities.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-700 mb-2">Extracted Entities</h3>
                  <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-700 leading-relaxed">
                    {inspectedTurn.nlpInfo.extractedEntities.join(' · ')}
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-2">
                  Tokens &amp; Stemming (Stopwords Removed)
                </h3>
                <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2 text-xs">
                  <div>
                    <span className="text-slate-500 block mb-1">Tokens:</span>
                    <code className="font-mono text-[11px] text-slate-800 break-words">
                      {inspectedTurn.nlpInfo.tokens.length > 0
                        ? inspectedTurn.nlpInfo.tokens.join(', ')
                        : 'None'}
                    </code>
                  </div>
                  <div className="pt-2 border-t border-slate-100">
                    <span className="text-slate-500 block mb-1">Porter Stems:</span>
                    <code className="font-mono text-[11px] text-teal-800 break-words">
                      {inspectedTurn.nlpInfo.stems.length > 0
                        ? inspectedTurn.nlpInfo.stems.join(', ')
                        : 'None'}
                    </code>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-2">
                  TF-IDF Knowledge Base Matches
                </h3>
                {inspectedTurn.nlpInfo.matchedFaqs.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-500">
                    No FAQ article exceeded similarity threshold; answered using contextual support
                    policy.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {inspectedTurn.nlpInfo.matchedFaqs.map((match) => (
                      <div
                        key={match.id}
                        className="bg-white border border-slate-200 rounded-lg p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono text-slate-500">KB-{match.id}</span>
                          <span className="font-mono tabular-nums font-medium text-teal-700">
                            {match.similarity.toFixed(2)} cosine
                          </span>
                        </div>
                        <p className="text-xs font-medium text-slate-900 leading-snug">
                          {match.question}
                        </p>
                        {match.matchedTerms.length > 0 && (
                          <p className="text-[11px] font-mono text-slate-500">
                            Matched: {match.matchedTerms.join(', ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
