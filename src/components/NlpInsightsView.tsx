import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { SupportAnalytics } from '../types/support';
import { fetchAnalytics } from '../lib/api';
import { formatIntent, formatSentiment } from '../lib/format';

interface NlpInsightsViewProps {
  refreshSignal: number;
}

export function NlpInsightsView({ refreshSignal }: NlpInsightsViewProps) {
  const [analytics, setAnalytics] = useState<SupportAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAnalytics();
      setAnalytics(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [refreshSignal]);

  if (loading) {
    return (
      <div className="p-6 space-y-6 bg-white flex-1">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-slate-100 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div className="p-6 bg-white flex-1">
        <div className="flex items-center gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-md px-3 py-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error || 'Unable to load NLP insights.'}</span>
        </div>
      </div>
    );
  }

  const totalRated = analytics.helpfulCount + analytics.unhelpfulCount;
  const helpfulRate =
    totalRated > 0 ? Math.round((analytics.helpfulCount / totalRated) * 100) : null;

  const maxIntentCount = Math.max(1, ...analytics.intentDistribution.map((i) => i.count));
  const maxSentimentCount = Math.max(1, ...analytics.sentimentBreakdown.map((s) => s.count));

  return (
    <div className="flex-1 overflow-y-auto bg-white p-6 space-y-8">
      {/* Summary KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Logged Interactions</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {analytics.totalInteractions}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Across {analytics.totalSessions} sessions ({analytics.resolvedSessions} resolved)
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Avg. Classifier Confidence</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {Math.round(analytics.avgConfidence * 100)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">Intent &amp; sentiment certainty</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Avg. Pipeline Latency</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {analytics.avgResponseTimeMs} ms
          </p>
          <p className="mt-1 text-xs text-slate-500">TF-IDF + Gemini end-to-end</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Customer Helpful Rating</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {helpfulRate !== null ? `${helpfulRate}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {analytics.helpfulCount} helpful · {analytics.escalatedCount} escalated
          </p>
        </div>
      </div>

      {/* Distributions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">Intent Classification Breakdown</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Distribution of detected customer support intents from SQLite logs
          </p>

          <div className="mt-5 space-y-3.5">
            {analytics.intentDistribution.length === 0 ? (
              <p className="text-xs text-slate-500">No intent records yet.</p>
            ) : (
              analytics.intentDistribution.map((row) => {
                const pct = Math.round((row.count / maxIntentCount) * 100);
                return (
                  <div key={row.intent} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{formatIntent(row.intent)}</span>
                      <span className="font-mono tabular-nums text-slate-600">{row.count}</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-700 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">Customer Sentiment Distribution</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Real-time tone analysis across logged support turns
          </p>

          <div className="mt-5 space-y-3.5">
            {analytics.sentimentBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500">No sentiment records yet.</p>
            ) : (
              analytics.sentimentBreakdown.map((row) => {
                const pct = Math.round((row.count / maxSentimentCount) * 100);
                const barColor =
                  row.sentiment === 'urgent'
                    ? 'bg-rose-600'
                    : row.sentiment === 'frustrated'
                    ? 'bg-amber-600'
                    : row.sentiment === 'positive'
                    ? 'bg-emerald-600'
                    : 'bg-slate-600';
                return (
                  <div key={row.sentiment} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {formatSentiment(row.sentiment)}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600">{row.count}</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${barColor} rounded-full`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Top Retrieved KB Articles */}
      <section className="border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/50">
          <h3 className="text-sm font-semibold text-slate-900">
            Most Retrieved Knowledge Base Articles
          </h3>
        </div>
        <table className="w-full text-left border-collapse">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
            <tr>
              <th className="py-2.5 pl-5 pr-3 w-20">ID</th>
              <th className="py-2.5 px-3">Question</th>
              <th className="py-2.5 px-3 w-48">Category</th>
              <th className="py-2.5 pl-3 pr-5 w-28 text-right">Retrievals</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 text-xs">
            {analytics.topFaqs.map((faq) => (
              <tr key={faq.id} className="h-10 hover:bg-slate-50">
                <td className="py-2 pl-5 pr-3 font-mono text-slate-500">KB-{faq.id}</td>
                <td className="py-2 px-3 font-medium text-slate-900">{faq.question}</td>
                <td className="py-2 px-3 text-slate-600">{faq.category}</td>
                <td className="py-2 pl-3 pr-5 text-right font-mono tabular-nums text-slate-900">
                  {faq.usageCount}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
