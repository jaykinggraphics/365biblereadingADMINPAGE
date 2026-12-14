import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Pencil, RefreshCw, Search, Trash2 } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { MONTHS } from '../../lib/readingPlan';
import { ConfirmModalState, DailyQuizRecord } from '../../types/admin';

interface PreparedQuizzesPageProps {
  refreshSignal: number;
  onNotice: (message: string, bad?: boolean) => void;
  onAskConfirm: (modal: ConfirmModalState) => void;
  onEditQuiz: (date: string) => void;
  onOpenPreview: (record: Partial<DailyQuizRecord>, title: string) => void;
  onQuizzesChanged?: () => void;
}

const PAGE_SIZE = 15;

export const PreparedQuizzesPage: React.FC<PreparedQuizzesPageProps> = ({
  refreshSignal,
  onNotice,
  onAskConfirm,
  onEditQuiz,
  onOpenPreview,
  onQuizzesChanged,
}) => {
  const [quizzes, setQuizzes] = useState<DailyQuizRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const loadQuizzes = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await sb
        .from('daily_quizzes')
        .select('quiz_date,chapter_reference,questions,published,auto_generated')
        .order('quiz_date', { ascending: true })
        .limit(400);
      if (error) throw error;
      setQuizzes((data as DailyQuizRecord[]) || []);
    } catch (err) {
      onNotice(
        err instanceof Error ? err.message : 'Unable to load prepared quizzes.',
        true
      );
    } finally {
      setLoading(false);
    }
  }, [onNotice]);

  useEffect(() => {
    loadQuizzes();
  }, [loadQuizzes, refreshSignal]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quizzes.filter((item) => {
      const matchesQuery = [item.quiz_date, item.chapter_reference]
        .join(' ')
        .toLowerCase()
        .includes(q);
      const matchesMonth = !monthFilter || item.quiz_date.slice(5, 7) === monthFilter;
      const matchesStatus =
        !statusFilter ||
        (statusFilter === 'published' ? item.published : !item.published);
      return matchesQuery && matchesMonth && matchesStatus;
    });
  }, [quizzes, search, monthFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleView = async (date: string) => {
    try {
      const { data, error } = await sb
        .from('daily_quizzes')
        .select('*')
        .eq('quiz_date', date)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('This prepared quiz could not be found.');
      const formatted = new Date(`${data.quiz_date}T00:00:00Z`).toLocaleDateString(
        'en-NG',
        { timeZone: 'UTC', day: 'numeric', month: 'long' }
      );
      onOpenPreview(data as DailyQuizRecord, `${formatted} · ${data.chapter_reference}`);
    } catch (err) {
      onNotice(
        `Quiz could not be opened: ${err instanceof Error ? err.message : 'Error'}`,
        true
      );
    }
  };

  const handleDelete = (date: string) => {
    onAskConfirm({
      title: 'Delete this Bible quiz?',
      message: `This permanently removes the saved quiz for ${date}.`,
      acceptLabel: 'Delete',
      onConfirm: async () => {
        const { error } = await sb.from('daily_quizzes').delete().eq('quiz_date', date);
        if (error) throw error;
        onNotice('Bible quiz deleted.');
        await loadQuizzes();
        onQuizzesChanged?.();
      },
    });
  };

  return (
    <section className="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F] sm:gap-4 sm:pb-5">
        <div>
          <h2 className="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
            Prepared Bible quizzes
          </h2>
          <p className="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
            Manage all saved daily Bible quizzes. Search, filter, view, edit, or remove a quiz.
          </p>
        </div>
        <button
          type="button"
          onClick={loadQuizzes}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-2 sm:px-4"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filters */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="space-y-1.5">
          <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
            Search quizzes
          </span>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search date or chapter"
              className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-9 pr-3 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
            />
          </div>
        </label>

        <label className="space-y-1.5">
          <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
            Month
          </span>
          <select
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
          >
            <option value="">All months</option>
            {MONTHS.map((m, idx) => (
              <option key={m} value={String(idx + 1).padStart(2, '0')}>
                {m}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1.5">
          <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
            Status
          </span>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
          >
            <option value="">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>
        </label>
      </div>

      {/* Count Summary */}
      <div className="mt-4 flex items-center justify-between text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
        <span>
          {filtered.length} {filtered.length === 1 ? 'quiz' : 'quizzes'}
        </span>
        <span>
          Page {safePage} of {totalPages}
        </span>
      </div>

      {/* Responsive Table */}
      <div className="mt-3 overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932]">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Chapter</th>
              <th className="px-4 py-3">Questions</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
            {loading ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]"
                >
                  Loading prepared quizzes…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]"
                >
                  No quizzes match these filters.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.quiz_date}
                  className="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]"
                >
                  <td className="px-4 py-3 font-mono text-xs text-[#23150E] tabular-nums dark:text-[#E2E4E9]">
                    {row.quiz_date}
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#542407] dark:text-[#F4F5F7]">
                    {row.chapter_reference}
                  </td>
                  <td className="px-4 py-3 text-[#756358] tabular-nums dark:text-[#9CA3AF]">
                    {Array.isArray(row.questions) ? row.questions.length : 0}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-xs font-semibold ${
                        row.published
                          ? 'text-[#15803D] dark:text-[#6EE7B7]'
                          : 'text-[#B45309] dark:text-[#FCD34D]'
                      }`}
                    >
                      {row.published ? 'Published · scheduled' : 'Draft'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#756358] dark:text-[#9CA3AF]">
                    {row.auto_generated ? 'AI backup' : 'Admin'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleView(row.quiz_date)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditQuiz(row.quiz_date)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#8B3A0E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] dark:hover:bg-[#282C36]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(row.quiz_date)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Previous</span>
        </button>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
};
