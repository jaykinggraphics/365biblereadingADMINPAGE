import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { sb } from '../../lib/supabase';
import {
  ensureMissingProfiles,
  ensureProfilesWarm,
  fetchDayQuizAttempts,
  getCachedDayAttempts,
  getCachedProfilesMap,
  invalidateDayAttempts,
} from '../../lib/quizPerformanceCache';
import {
  daysInPlanMonth,
  MONTHS,
  PLAN_YEAR,
  studyPlanForDate,
} from '../../lib/readingPlan';
import { ConfirmModalState, QuizAttemptRow } from '../../types/admin';
import { QuizAttemptDetailModal } from '../ui/QuizAttemptDetailModal';
import { QuizDeletePolicyModal } from '../ui/QuizDeletePolicyModal';

interface QuizPerformancePageProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onNotice: (message: string, bad?: boolean) => void;
  onAskConfirm: (modal: ConfirmModalState) => void;
}

interface MemberQuizSummary {
  userId: string;
  username: string;
  fullName: string;
  attempts: QuizAttemptRow[];
  initialAttempt: QuizAttemptRow;
  retakeAttempts: QuizAttemptRow[];
  latestAttempt: QuizAttemptRow;
}

export const QuizPerformancePage: React.FC<QuizPerformancePageProps> = ({
  selectedDate,
  onSelectDate,
  onNotice,
  onAskConfirm,
}) => {
  const quizDate = selectedDate || `${PLAN_YEAR}-01-01`;
  const [, , monthStr, dayStr] =
    quizDate.match(/^(\d{4})-(\d{2})-(\d{2})$/) || [];
  const currentMonth = Number(monthStr) || 1;
  const currentDay = Number(dayStr) || 1;
  const daysCount = daysInPlanMonth(currentMonth);

  const plan = studyPlanForDate(quizDate);
  const assignedChapter = plan?.chapter || 'Genesis 1';

  const [summaries, setSummaries] = useState<MemberQuizSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [reviewUserId, setReviewUserId] = useState<string | null>(null);
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const loadSeqRef = useRef(0);

  const buildSummaries = useCallback((rawRows: QuizAttemptRow[]) => {
    const profileMap = getCachedProfilesMap();
    const sortedRows = [...rawRows].sort((a, b) => {
      if (a.created_at && b.created_at) {
        return String(a.created_at).localeCompare(String(b.created_at));
      }
      return 0;
    });

    const grouped = new Map<string, QuizAttemptRow[]>();
    for (const row of sortedRows) {
      const list = grouped.get(row.user_id) || [];
      list.push(row);
      grouped.set(row.user_id, list);
    }

    const list: MemberQuizSummary[] = Array.from(grouped.entries()).map(
      ([userId, attempts]) => {
        const prof = profileMap.get(userId);
        const username = prof?.username || prof?.full_name || 'Member';
        const fullName =
          prof?.full_name && prof.full_name !== username ? prof.full_name : '';

        return {
          userId,
          username,
          fullName,
          attempts,
          initialAttempt: attempts[0],
          retakeAttempts: attempts.slice(1),
          latestAttempt: attempts[attempts.length - 1],
        };
      }
    );

    list.sort((a, b) => a.username.localeCompare(b.username));
    return list;
  }, []);

  const prefetchAdjacentDays = useCallback((date: string) => {
    const d = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return;
    for (const delta of [-1, 1]) {
      const adj = new Date(d.getTime());
      adj.setUTCDate(adj.getUTCDate() + delta);
      if (adj.getUTCFullYear() !== PLAN_YEAR) continue;
      const adjDate = adj.toISOString().slice(0, 10);
      if (!getCachedDayAttempts(adjDate)) {
        fetchDayQuizAttempts(adjDate).catch(() => {
          // silent background prefetch
        });
      }
    }
  }, []);

  const loadDayPerformance = useCallback(
    async (date: string, force = false) => {
      const seq = ++loadSeqRef.current;
      const cachedRows = getCachedDayAttempts(date);
      if (cachedRows && !force) {
        setSummaries(buildSummaries(cachedRows));
      }
      setLoading(!cachedRows || force);

      try {
        const [rawRows] = await Promise.all([
          fetchDayQuizAttempts(date),
          ensureProfilesWarm(false),
        ]);
        if (loadSeqRef.current !== seq) return;

        const userIds = rawRows.map((x) => x.user_id).filter(Boolean);
        await ensureMissingProfiles(userIds);
        if (loadSeqRef.current !== seq) return;

        setSummaries(buildSummaries(rawRows));
        prefetchAdjacentDays(date);
      } catch (err) {
        if (loadSeqRef.current !== seq) return;
        onNotice(
          `Quiz performance could not load: ${
            err instanceof Error ? err.message : 'Error'
          }`,
          true
        );
      } finally {
        if (loadSeqRef.current === seq) setLoading(false);
      }
    },
    [buildSummaries, onNotice, prefetchAdjacentDays]
  );

  useEffect(() => {
    loadDayPerformance(quizDate);
  }, [quizDate, loadDayPerformance]);

  const handleMonthChange = (newMonth: number) => {
    const clampedDay = Math.min(daysInPlanMonth(newMonth), Math.max(1, currentDay));
    const nextDate = `${PLAN_YEAR}-${String(newMonth).padStart(2, '0')}-${String(
      clampedDay
    ).padStart(2, '0')}`;
    onSelectDate(nextDate);
  };

  const handleDayChange = (newDay: number) => {
    const nextDate = `${PLAN_YEAR}-${String(currentMonth).padStart(2, '0')}-${String(
      newDay
    ).padStart(2, '0')}`;
    onSelectDate(nextDate);
  };

  const handleStepDay = (delta: number) => {
    const d = new Date(`${quizDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + delta);
    if (d.getUTCFullYear() === PLAN_YEAR) {
      onSelectDate(d.toISOString().slice(0, 10));
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter((item) => {
      const matchesQuery =
        !q ||
        item.username.toLowerCase().includes(q) ||
        item.fullName.toLowerCase().includes(q);
      const matchesStatus =
        !statusFilter ||
        (statusFilter === 'passed' && item.latestAttempt.passed) ||
        (statusFilter === 'failed' && !item.latestAttempt.passed) ||
        (statusFilter === 'retaken' && item.retakeAttempts.length > 0);
      return matchesQuery && matchesStatus;
    });
  }, [summaries, search, statusFilter]);

  const passedCount = useMemo(
    () => summaries.filter((s) => s.latestAttempt.passed).length,
    [summaries]
  );
  const retakenMembersCount = useMemo(
    () => summaries.filter((s) => s.retakeAttempts.length > 0).length,
    [summaries]
  );

  const activeReviewSummary = useMemo(
    () =>
      reviewUserId
        ? summaries.find((s) => s.userId === reviewUserId) || null
        : null,
    [summaries, reviewUserId]
  );

  const deleteAttemptIds = async (ids: string[]): Promise<boolean> => {
    const validIds = ids.filter(Boolean);
    if (!validIds.length) {
      throw new Error('No attempt ID found to delete.');
    }
    const { data, error } = await sb
      .from('quiz_attempts')
      .delete()
      .in('id', validIds)
      .select('id');
    if (error) {
      const msg = `${error.code || ''} ${error.message || ''}`;
      if (/42501|permission denied|row-level security/i.test(msg)) {
        setShowPolicyModal(true);
        return false;
      }
      throw error;
    }
    if (!data || data.length === 0) {
      setShowPolicyModal(true);
      return false;
    }
    return true;
  };

  const handleDeleteMemberDay = (item: MemberQuizSummary) => {
    const count = item.attempts.length;
    onAskConfirm({
      title: count === 1 ? 'Delete quiz attempt?' : 'Delete quiz attempts?',
      message: `This permanently removes ${
        count === 1 ? 'the quiz attempt' : `all ${count} quiz attempts`
      } for ${item.username} on ${quizDate}.`,
      acceptLabel: 'Delete',
      tone: 'danger',
      onConfirm: async () => {
        const deleted = await deleteAttemptIds(item.attempts.map((a) => a.id));
        if (!deleted) return;
        invalidateDayAttempts(quizDate);
        if (reviewUserId === item.userId) setReviewUserId(null);
        onNotice(
          count === 1
            ? 'Quiz attempt deleted.'
            : `${count} quiz attempts deleted.`
        );
        await loadDayPerformance(quizDate, true);
      },
    });
  };

  const handleDeleteSingleAttempt = (
    item: MemberQuizSummary,
    attempt: QuizAttemptRow,
    label: string
  ) => {
    onAskConfirm({
      title: `Delete ${label.toLowerCase()}?`,
      message: `This permanently removes ${label.toLowerCase()} (${attempt.score}%) for ${item.username} on ${quizDate}.`,
      acceptLabel: 'Delete',
      tone: 'danger',
      onConfirm: async () => {
        const deleted = await deleteAttemptIds([attempt.id]);
        if (!deleted) return;
        invalidateDayAttempts(quizDate);
        onNotice(`${label} deleted.`);
        await loadDayPerformance(quizDate, true);
      },
    });
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Day Selector & Summary Card */}
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-5 lg:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F] sm:gap-4 sm:pb-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
              Bible quiz performance by day
            </h2>
            <p className="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
              Select a month and day to review every member who attempted the quiz, their initial score, and any retake scores.
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadDayPerformance(quizDate, true)}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-2 sm:px-4"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* 4-Column Month/Day Planner Toolbar (Same pattern as Study Editor & Quiz Builder) */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-5 sm:gap-4 lg:grid-cols-4">
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">
              Choose month
            </span>
            <select
              value={currentMonth}
              onChange={(e) => handleMonthChange(Number(e.target.value))}
              className="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:px-3 sm:text-sm"
            >
              {MONTHS.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">
              Choose day
            </span>
            <select
              value={currentDay}
              onChange={(e) => handleDayChange(Number(e.target.value))}
              className="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C] sm:h-10 sm:px-3 sm:text-sm"
            >
              {Array.from({ length: daysCount }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  Day {i + 1}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[#23150E] dark:text-[#E5E7EB] sm:text-xs">
              Assigned chapter
            </span>
            <select
              value={assignedChapter}
              disabled
              className="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#F3ECE7] px-2.5 text-xs font-semibold text-[#542407] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] sm:h-10 sm:px-3 sm:text-sm"
            >
              <option value={assignedChapter}>{assignedChapter}</option>
            </select>
          </label>

          <div className="flex items-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => handleStepDay(-1)}
              disabled={quizDate === `${PLAN_YEAR}-01-01`}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-2 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-1.5 sm:px-3"
            >
              <ChevronLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="sm:hidden">Prev</span>
              <span className="hidden sm:inline">Previous</span>
            </button>
            <button
              type="button"
              onClick={() => handleStepDay(1)}
              disabled={quizDate === `${PLAN_YEAR}-12-31`}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-2 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-1.5 sm:px-3"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-4 grid grid-cols-3 gap-2 sm:mt-5 sm:gap-4">
          <div className="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-2.5 dark:border-[#262932] dark:bg-[#101115] sm:p-4">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
                Attempted
              </span>
              <Users className="hidden h-4 w-4 shrink-0 text-[#E86324] dark:text-[#FB923C] sm:block" />
            </div>
            <p className="mt-1 font-display text-lg font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-1.5 sm:text-2xl">
              {summaries.length}
            </p>
          </div>

          <div className="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-2.5 dark:border-[#262932] dark:bg-[#101115] sm:p-4">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
                Passed
              </span>
              <Trophy className="hidden h-4 w-4 shrink-0 text-[#15803D] dark:text-[#6EE7B7] sm:block" />
            </div>
            <p className="mt-1 font-display text-lg font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-1.5 sm:text-2xl">
              {passedCount}
            </p>
          </div>

          <div className="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-2.5 dark:border-[#262932] dark:bg-[#101115] sm:p-4">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
                Retaken
              </span>
              <RotateCcw className="hidden h-4 w-4 shrink-0 text-[#B45309] dark:text-[#FCD34D] sm:block" />
            </div>
            <p className="mt-1 font-display text-lg font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-1.5 sm:text-2xl">
              {retakenMembersCount}
            </p>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
              Search username
            </span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by username or name…"
                className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-9 pr-3 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
              />
            </div>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
              Filter by result
            </span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
            >
              <option value="">All attempts</option>
              <option value="passed">Passed</option>
              <option value="failed">Retake needed</option>
              <option value="retaken">Retaken (multiple attempts)</option>
            </select>
          </label>
        </div>

        {/* Performance Count */}
        <div className="mt-4 flex items-center justify-between text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
          <span>
            {filtered.length} {filtered.length === 1 ? 'member' : 'members'} on{' '}
            <strong className="font-mono text-[#23150E] dark:text-[#F4F5F7]">
              {quizDate}
            </strong>
          </span>
          <span>{assignedChapter}</span>
        </div>

        {/* Members Attempted Table */}
        <div className="mt-3 overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932]">
          <table className="w-full min-w-[840px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">First score</th>
                <th className="px-4 py-3">Retake status</th>
                <th className="px-4 py-3">Retake scores</th>
                <th className="px-4 py-3">Final status</th>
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
                    Loading quiz performance…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]"
                  >
                    No members attempted the quiz for {MONTHS[currentMonth - 1]} Day{' '}
                    {currentDay}.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const hasRetake = item.retakeAttempts.length > 0;
                  return (
                    <tr
                      key={item.userId}
                      className="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#542407] dark:text-[#F4F5F7]">
                          {item.username}
                        </p>
                        {item.fullName && (
                          <p className="text-xs text-[#756358] dark:text-[#9CA3AF]">
                            {item.fullName}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 tabular-nums">
                        <span className="font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          {item.initialAttempt.score}%
                        </span>{' '}
                        <span className="text-xs text-[#756358] dark:text-[#9CA3AF]">
                          ({item.initialAttempt.correct_answers}/
                          {item.initialAttempt.total_questions})
                        </span>
                      </td>

                      <td className="px-4 py-3 text-xs font-semibold">
                        {hasRetake ? (
                          <span className="text-[#8B3A0E] dark:text-[#FB923C]">
                            Retaken ({item.retakeAttempts.length}×)
                          </span>
                        ) : item.initialAttempt.passed ? (
                          <span className="text-[#756358] dark:text-[#9CA3AF]">
                            No retake needed
                          </span>
                        ) : (
                          <span className="text-[#B45309] dark:text-[#FCD34D]">
                            Retake pending
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs tabular-nums text-[#23150E] dark:text-[#E2E4E9]">
                        {hasRetake ? (
                          <div className="space-y-1">
                            {item.retakeAttempts.map((retake, rIdx) => (
                              <div key={retake.id || rIdx}>
                                <span className="font-medium text-[#756358] dark:text-[#9CA3AF]">
                                  Retake {rIdx + 1}:
                                </span>{' '}
                                <span className="font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                                  {retake.score}%
                                </span>{' '}
                                <span className="text-[#756358] dark:text-[#9CA3AF]">
                                  ({retake.correct_answers}/
                                  {retake.total_questions})
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[#756358] dark:text-[#9CA3AF]">
                            —
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            item.latestAttempt.passed
                              ? 'text-[#15803D] dark:text-[#6EE7B7]'
                              : 'text-[#B45309] dark:text-[#FCD34D]'
                          }`}
                        >
                          {item.latestAttempt.passed ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>
                                PASSED ({item.latestAttempt.score}%)
                              </span>
                            </>
                          ) : (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>
                                RETAKE ({item.latestAttempt.score}%)
                              </span>
                            </>
                          )}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setReviewUserId(item.userId)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMemberDay(item)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <QuizAttemptDetailModal
        open={Boolean(activeReviewSummary)}
        username={activeReviewSummary?.username || ''}
        fullName={activeReviewSummary?.fullName}
        studyDate={quizDate}
        chapterReference={assignedChapter}
        attempts={activeReviewSummary?.attempts || []}
        onClose={() => setReviewUserId(null)}
        onDeleteAttempt={
          activeReviewSummary
            ? (attempt, label) =>
                handleDeleteSingleAttempt(activeReviewSummary, attempt, label)
            : undefined
        }
      />

      <QuizDeletePolicyModal
        open={showPolicyModal}
        onClose={() => setShowPolicyModal(false)}
      />
    </div>
  );
};
