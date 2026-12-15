import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Search,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import type { InteractionLog } from '../types/support';
import { fetchInteractionLogs, submitLogFeedback } from '../lib/api';
import { formatDateTime, formatIntent, formatSentiment, INTENT_LABELS } from '../lib/format';

interface InteractionLogsViewProps {
  onOpenSession: (sessionId: string) => void;
}

const SENTIMENT_FILTERS = ['all', 'positive', 'neutral', 'frustrated', 'urgent'] as const;

export function InteractionLogsView({ onOpenSession }: InteractionLogsViewProps) {
  const [logs, setLogs] = useState<InteractionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [intentFilter, setIntentFilter] = useState('all');
  const [sentimentFilter, setSentimentFilter] = useState<string>('all');
  const [selectedLog, setSelectedLog] = useState<InteractionLog | null>(null);

  const loadLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await fetchInteractionLogs({
        search: search.trim() || undefined,
        intent: intentFilter,
        sentiment: sentimentFilter,
        limit: 150,
      });
      setLogs(items);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLogs();
    }, 180);
    return () => clearTimeout(timer);
  }, [search, intentFilter, sentimentFilter]);

  const handleFeedback = async (logId: number, feedback: 'helpful' | 'unhelpful') => {
    try {
      const updated = await submitLogFeedback(logId, feedback);
      setLogs((prev) => prev.map((item) => (item.id === logId ? updated : item)));
      if (selectedLog?.id === logId) {
        setSelectedLog(updated);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-white">
      {/* Filter Toolbar */}
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/40">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search messages, visitors, or responses..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            />
          </div>

          <label htmlFor="intent-filter" className="sr-only">
            Filter by intent
          </label>
          <select
            id="intent-filter"
            value={intentFilter}
            onChange={(e) => setIntentFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">All Intents</option>
            {Object.entries(INTENT_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {SENTIMENT_FILTERS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSentimentFilter(s)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sentimentFilter === s
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {s === 'all' ? 'All Sentiments' : formatSentiment(s)}
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
          {logs.length} {logs.length === 1 ? 'record' : 'records'}
        </div>
      </div>

      {error && (
        <div className="mx-6 mt-4 flex items-center gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-md px-3 py-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Table + Detail Split */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="p-6 space-y-2.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-10 bg-slate-100 rounded animate-pulse border border-slate-200/60"
                />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <div className="p-12 text-center max-w-md mx-auto">
              <h3 className="text-sm font-semibold text-slate-900">No interaction logs match</h3>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                Adjust your search query or filters, or start a new conversation in the Live Chatbot
                to record new SQLite interaction logs.
              </p>
              {(search || intentFilter !== 'all' || sentimentFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setIntentFilter('all');
                    setSentimentFilter('all');
                  }}
                  className="mt-4 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
                <tr className="text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-6 pr-3 w-16">ID</th>
                  <th className="py-2.5 px-3">Customer &amp; Inquiry</th>
                  <th className="py-2.5 px-3 w-40">Intent</th>
                  <th className="py-2.5 px-3 w-28">Sentiment</th>
                  <th className="py-2.5 px-3 w-24 text-right">Conf.</th>
                  <th className="py-2.5 px-3 w-24 text-right">Latency</th>
                  <th className="py-2.5 px-3 w-28">Feedback</th>
                  <th className="py-2.5 pl-3 pr-6 w-36 text-right">Logged At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-xs">
                {logs.map((log) => {
                  const isSelected = selectedLog?.id === log.id;
                  return (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className={`h-11 transition-colors cursor-pointer ${
                        isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 pl-6 pr-3 font-mono tabular-nums text-slate-500">
                        #{log.id}
                      </td>
                      <td className="py-2 px-3 max-w-md">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900 shrink-0">
                            {log.visitorName || 'Guest'}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-slate-600 truncate">{log.userMessage}</span>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                        {formatIntent(log.detectedIntent)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={
                            log.sentiment === 'urgent'
                              ? 'text-rose-700 font-medium'
                              : log.sentiment === 'frustrated'
                              ? 'text-amber-700 font-medium'
                              : log.sentiment === 'positive'
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-600'
                          }
                        >
                          {formatSentiment(log.sentiment)}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                        {Math.round(log.confidenceScore * 100)}%
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                        {log.responseTimeMs} ms
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {log.feedback === 'helpful' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Helpful
                          </span>
                        ) : log.feedback === 'unhelpful' ? (
                          <span className="inline-flex items-center gap-1 text-rose-700">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Unhelpful
                          </span>
                        ) : (
                          <span className="text-slate-400">Unrated</span>
                        )}
                      </td>
                      <td className="py-2 pl-3 pr-6 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Side detail drawer */}
        {selectedLog && (
          <aside className="w-96 shrink-0 border-l border-slate-200 bg-slate-50/60 flex flex-col overflow-y-auto p-5 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Interaction Log #{selectedLog.id}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Session {selectedLog.sessionId}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close detail panel"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-1">Customer Message</h4>
                <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 leading-relaxed">
                  {selectedLog.userMessage}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-1">Bot Response</h4>
                <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                  {selectedLog.botResponse}
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2">NLP Metadata</h4>
              <dl className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white text-xs">
                <div className="flex justify-between px-3 py-2">
                  <dt className="text-slate-500">Intent</dt>
                  <dd className="font-medium text-slate-900">
                    {formatIntent(selectedLog.detectedIntent)}
                  </dd>
                </div>
                <div className="flex justify-between px-3 py-2">
                  <dt className="text-slate-500">Confidence</dt>
                  <dd className="font-mono tabular-nums text-slate-900">
                    {Math.round(selectedLog.confidenceScore * 100)}%
                  </dd>
                </div>
                <div className="flex justify-between px-3 py-2">
                  <dt className="text-slate-500">Sentiment</dt>
                  <dd className="text-slate-900">{formatSentiment(selectedLog.sentiment)}</dd>
                </div>
                <div className="flex justify-between px-3 py-2">
                  <dt className="text-slate-500">Escalated</dt>
                  <dd className="text-slate-900">{selectedLog.escalated ? 'Yes' : 'No'}</dd>
                </div>
              </dl>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2">Rate Response Quality</h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleFeedback(selectedLog.id, 'helpful')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    selectedLog.feedback === 'helpful'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  Helpful
                </button>
                <button
                  type="button"
                  onClick={() => handleFeedback(selectedLog.id, 'unhelpful')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    selectedLog.feedback === 'unhelpful'
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                  Unhelpful
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenSession(selectedLog.sessionId)}
              className="w-full py-2 px-4 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Open Conversation Thread
            </button>
          </aside>
        )}
      </div>
    </div>
  );
}
