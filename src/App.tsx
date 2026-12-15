import { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Download,
  FileText,
  Menu,
  MessageSquare,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import type { ChatSession, InteractionLog, SessionStatus } from './types/support';
import {
  createNewSession,
  fetchSessionMessages,
  fetchSessions,
  patchSessionStatus,
  sendChatMessage,
  submitLogFeedback,
} from './lib/api';
import { ChatWorkspace } from './components/ChatWorkspace';
import { InteractionLogsView } from './components/InteractionLogsView';
import { KnowledgeBaseView } from './components/KnowledgeBaseView';
import { NlpInsightsView } from './components/NlpInsightsView';

type NavTab = 'chat' | 'logs' | 'kb' | 'insights';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof MessageSquare }> = [
  { id: 'chat', label: 'Live Chatbot', icon: MessageSquare },
  { id: 'logs', label: 'Interaction Logs', icon: FileText },
  { id: 'kb', label: 'Knowledge Base', icon: BookOpen },
  { id: 'insights', label: 'NLP Insights', icon: BarChart3 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('chat');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<InteractionLog[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [openKbCreate, setOpenKbCreate] = useState(false);
  const [insightsRefreshSignal, setInsightsRefreshSignal] = useState(0);

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? null;

  const loadSessions = async (preferredSessionId?: string) => {
    setLoadingSessions(true);
    try {
      const list = await fetchSessions();
      setSessions(list);
      const targetId =
        preferredSessionId ??
        (activeSessionId && list.some((s) => s.id === activeSessionId)
          ? activeSessionId
          : list[0]?.id ?? null);
      setActiveSessionId(targetId);
    } catch (err) {
      setChatError((err as Error).message);
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    void loadSessions();
  }, []);

  useEffect(() => {
    if (!activeSessionId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setLoadingMessages(true);
    setChatError(null);
    fetchSessionMessages(activeSessionId)
      .then((res) => {
        if (!cancelled) {
          setMessages(res.messages);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setChatError((err as Error).message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingMessages(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeSessionId]);

  const handleCreateSession = async (visitorName: string) => {
    setChatError(null);
    try {
      const created = await createNewSession(visitorName, 'Web Widget');
      setSessions((prev) => [created, ...prev]);
      setActiveSessionId(created.id);
      setMessages([]);
      setActiveTab('chat');
    } catch (err) {
      setChatError((err as Error).message);
    }
  };

  const handleSendMessage = async (text: string) => {
    setSending(true);
    setChatError(null);
    try {
      const result = await sendChatMessage({
        sessionId: activeSessionId ?? undefined,
        message: text,
      });

      setSessions((prev) => {
        const exists = prev.some((s) => s.id === result.session.id);
        const updated = exists
          ? prev.map((s) => (s.id === result.session.id ? result.session : s))
          : [result.session, ...prev];
        return [...updated].sort(
          (a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime()
        );
      });

      if (activeSessionId !== result.session.id) {
        setActiveSessionId(result.session.id);
      }
      setMessages((prev) => [...prev, result.log]);
    } catch (err) {
      setChatError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  const handleUpdateStatus = async (sessionId: string, status: SessionStatus) => {
    setChatError(null);
    try {
      const updated = await patchSessionStatus(sessionId, status);
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? updated : s)));
    } catch (err) {
      setChatError((err as Error).message);
    }
  };

  const handleFeedback = async (logId: number, feedback: 'helpful' | 'unhelpful') => {
    try {
      const updated = await submitLogFeedback(logId, feedback);
      setMessages((prev) => prev.map((m) => (m.id === logId ? updated : m)));
    } catch (err) {
      setChatError((err as Error).message);
    }
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Live Chatbot';

  return (
    <div className="h-screen w-full flex bg-slate-50 text-slate-900 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Kestrel Support
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-teal-50 text-teal-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 font-medium'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 flex items-center gap-3">
          <img
            src="/src/assets/images/avatar_support_lead_1797333404100.jpg"
            alt="Sarah Jenkins"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">Sarah Jenkins</p>
            <p className="text-xs text-slate-500 truncate">Support Operations</p>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white border-r border-slate-200 flex flex-col z-50">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900">
                Kestrel Support
              </span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors cursor-pointer ${
                      active
                        ? 'bg-teal-50 text-teal-800 font-semibold'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Top Header */}
        <header className="h-16 px-6 border-b border-slate-200 bg-white flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap">Support Desk</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">{activeNavLabel}</h1>
            </div>
          </div>

          <div className="shrink-0">
            {activeTab === 'chat' && (
              <button
                type="button"
                onClick={() => handleCreateSession('Guest Visitor')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New Conversation
              </button>
            )}
            {activeTab === 'logs' && (
              <a
                href="/api/logs/export"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </a>
            )}
            {activeTab === 'kb' && (
              <button
                type="button"
                onClick={() => setOpenKbCreate(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add FAQ Article
              </button>
            )}
            {activeTab === 'insights' && (
              <button
                type="button"
                onClick={() => setInsightsRefreshSignal((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh Metrics
              </button>
            )}
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 flex flex-col min-h-0">
          {activeTab === 'chat' && (
            <ChatWorkspace
              sessions={sessions}
              activeSession={activeSession}
              messages={messages}
              loadingSessions={loadingSessions}
              loadingMessages={loadingMessages}
              sending={sending}
              errorMessage={chatError}
              onSelectSession={(id) => setActiveSessionId(id)}
              onCreateSession={handleCreateSession}
              onSendMessage={handleSendMessage}
              onUpdateStatus={handleUpdateStatus}
              onFeedback={handleFeedback}
              onNavigateKnowledgeBase={() => setActiveTab('kb')}
            />
          )}

          {activeTab === 'logs' && (
            <InteractionLogsView
              onOpenSession={(sessionId) => {
                setActiveSessionId(sessionId);
                setActiveTab('chat');
              }}
            />
          )}

          {activeTab === 'kb' && (
            <KnowledgeBaseView
              externalOpenCreate={openKbCreate}
              onConsumeExternalCreate={() => setOpenKbCreate(false)}
            />
          )}

          {activeTab === 'insights' && (
            <NlpInsightsView refreshSignal={insightsRefreshSignal} />
          )}
        </main>
      </div>
    </div>
  );
}
