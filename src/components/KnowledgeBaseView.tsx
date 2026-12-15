import { useEffect, useState } from 'react';
import { AlertTriangle, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { FaqItem } from '../types/support';
import { createFaqItem, deleteFaqItem, fetchFaqs, updateFaqItem } from '../lib/api';
import { formatDateTime } from '../lib/format';

interface KnowledgeBaseViewProps {
  externalOpenCreate: boolean;
  onConsumeExternalCreate: () => void;
}

const CATEGORIES = [
  'All',
  'Billing & Subscriptions',
  'Account & Security',
  'Shipping & Returns',
  'Technical Support',
  'Pricing & Plans',
  'Human Support & SLA',
];

export function KnowledgeBaseView({
  externalOpenCreate,
  onConsumeExternalCreate,
}: KnowledgeBaseViewProps) {
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<FaqItem | null>(null);
  const [formCategory, setFormCategory] = useState('Billing & Subscriptions');
  const [formQuestion, setFormQuestion] = useState('');
  const [formAnswer, setFormAnswer] = useState('');
  const [formKeywords, setFormKeywords] = useState('');
  const [saving, setSaving] = useState(false);

  const loadFaqs = async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await fetchFaqs(category, search.trim() || undefined);
      setFaqs(items);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadFaqs();
    }, 150);
    return () => clearTimeout(timer);
  }, [category, search]);

  useEffect(() => {
    if (externalOpenCreate) {
      openCreateModal();
      onConsumeExternalCreate();
    }
  }, [externalOpenCreate]);

  const openCreateModal = () => {
    setEditingFaq(null);
    setFormCategory('Billing & Subscriptions');
    setFormQuestion('');
    setFormAnswer('');
    setFormKeywords('');
    setModalOpen(true);
  };

  const openEditModal = (faq: FaqItem) => {
    setEditingFaq(faq);
    setFormCategory(faq.category);
    setFormQuestion(faq.question);
    setFormAnswer(faq.answer);
    setFormKeywords(faq.keywords);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formQuestion.trim() || !formAnswer.trim()) return;
    setSaving(true);
    setError(null);
    try {
      if (editingFaq) {
        await updateFaqItem(editingFaq.id, {
          category: formCategory,
          question: formQuestion,
          answer: formAnswer,
          keywords: formKeywords,
        });
      } else {
        await createFaqItem({
          category: formCategory,
          question: formQuestion,
          answer: formAnswer,
          keywords: formKeywords,
        });
      }
      setModalOpen(false);
      await loadFaqs();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await deleteFaqItem(id);
      setFaqs((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-white">
      {/* Toolbar */}
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/40">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search questions, answers, or keywords..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  category === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Article
        </button>
      </div>

      {error && (
        <div className="mx-6 mt-4 flex items-center gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-md px-3 py-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* FAQ list */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-36 bg-slate-100 border border-slate-200 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : faqs.length === 0 ? (
          <div className="p-12 text-center max-w-md mx-auto">
            <h3 className="text-sm font-semibold text-slate-900">No FAQ articles found</h3>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Add customer support articles here. The NLP TF-IDF retriever immediately indexes every
              saved entry for live chatbot responses.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
            >
              Add First FAQ Article
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {faqs.map((faq) => (
              <article
                key={faq.id}
                className="border border-slate-200 rounded-lg p-5 bg-white flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-slate-500">KB-{faq.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-teal-800 truncate">{faq.category}</span>
                    </div>
                    <span className="font-mono tabular-nums shrink-0">
                      {faq.usageCount} {faq.usageCount === 1 ? 'hit' : 'hits'}
                    </span>
                  </div>

                  <h3 className="mt-2 text-sm font-semibold text-slate-900 leading-snug">
                    {faq.question}
                  </h3>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">{faq.answer}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
                  <div className="text-slate-500 truncate">
                    <span className="font-medium text-slate-700">Keywords: </span>
                    <span className="font-mono text-[11px]">{faq.keywords || 'None'}</span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 mr-2 hidden sm:inline">
                      {formatDateTime(faq.updatedAt)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Edit KB-${faq.id}`}
                      onClick={() => openEditModal(faq)}
                      className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete KB-${faq.id}`}
                      onClick={() => handleDelete(faq.id)}
                      className="p-1.5 text-slate-500 hover:text-rose-700 rounded hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingFaq ? `Edit Knowledge Article KB-${editingFaq.id}` : 'Add FAQ Article'}
              </h3>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label htmlFor="faq-category" className="block text-xs font-medium text-slate-700 mb-1">
                  Category
                </label>
                <select
                  id="faq-category"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="faq-question" className="block text-xs font-medium text-slate-700 mb-1">
                  Customer Question
                </label>
                <input
                  id="faq-question"
                  type="text"
                  required
                  value={formQuestion}
                  onChange={(e) => setFormQuestion(e.target.value)}
                  placeholder="e.g. How do I update my workspace billing email?"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label htmlFor="faq-answer" className="block text-xs font-medium text-slate-700 mb-1">
                  Verified Answer
                </label>
                <textarea
                  id="faq-answer"
                  required
                  rows={4}
                  value={formAnswer}
                  onChange={(e) => setFormAnswer(e.target.value)}
                  placeholder="Provide clear, accurate instructions for the chatbot to cite..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label htmlFor="faq-keywords" className="block text-xs font-medium text-slate-700 mb-1">
                  TF-IDF Keywords (comma-separated)
                </label>
                <input
                  id="faq-keywords"
                  type="text"
                  value={formKeywords}
                  onChange={(e) => setFormKeywords(e.target.value)}
                  placeholder="e.g. billing email, invoice recipient, finance"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingFaq ? 'Save Changes' : 'Create Article'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
