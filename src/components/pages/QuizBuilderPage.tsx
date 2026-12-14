import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  HelpCircle,
  Save,
  Send,
  Wand2,
} from 'lucide-react';
import { sb } from '../../lib/supabase';
import {
  daysInPlanMonth,
  MONTHS,
  PLAN_YEAR,
  studyPlanForDate,
} from '../../lib/readingPlan';
import { parsePastedQuizQuestions } from '../../lib/quizFormat';
import { ConfirmModalState, DailyQuizRecord, QuizQuestion } from '../../types/admin';

interface QuizBuilderPageProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  adminUserId: string;
  onNotice: (message: string, bad?: boolean) => void;
  onAskConfirm: (modal: ConfirmModalState) => void;
  onOpenPreview: (record: Partial<DailyQuizRecord>, title: string) => void;
  onQuizzesChanged: () => void;
}

const createEmptyQuestion = (chapterRef: string): QuizQuestion => ({
  question: '',
  options: ['', '', '', ''],
  correct: 0,
  explanation: '',
  reference: chapterRef,
});

export const QuizBuilderPage: React.FC<QuizBuilderPageProps> = ({
  selectedDate,
  onSelectDate,
  adminUserId,
  onNotice,
  onAskConfirm,
  onOpenPreview,
  onQuizzesChanged,
}) => {
  const quizDate = selectedDate || `${PLAN_YEAR}-01-01`;
  const [, , monthStr, dayStr] =
    quizDate.match(/^(\d{4})-(\d{2})-(\d{2})$/) || [];
  const currentMonth = Number(monthStr) || 1;
  const currentDay = Number(dayStr) || 1;
  const daysCount = daysInPlanMonth(currentMonth);

  const plan = studyPlanForDate(quizDate);
  const assignedChapter = plan?.chapter || 'Genesis 1';

  const [questionCount, setQuestionCount] = useState<10 | 20>(20);
  const [questions, setQuestions] = useState<QuizQuestion[]>(() =>
    Array.from({ length: 20 }, () => createEmptyQuestion('Genesis 1'))
  );
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [published, setPublished] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Not published');
  const [savingMode, setSavingMode] = useState<'draft' | 'publish' | null>(null);
  const [loadingQuiz, setLoadingQuiz] = useState(false);

  const [monthStats, setMonthStats] = useState<{
    published: number;
    drafts: number;
    empty: number;
    total: number;
    percent: number;
  } | null>(null);
  const [monthProgressError, setMonthProgressError] = useState('');

  // Paste full questions importer
  const [fullPasteText, setFullPasteText] = useState('');
  const [pasteStatus, setPasteStatus] = useState(
    'Your existing questions will be replaced when you auto-fill.'
  );

  const quizLoadRequestRef = useRef(0);
  const questionCountRef = useRef(questionCount);
  questionCountRef.current = questionCount;

  const resizeQuestions = (
    count: 10 | 20,
    existing: QuizQuestion[],
    ref: string
  ) =>
    Array.from({ length: count }, (_, i) => {
      const q = existing[i];
      if (!q) return createEmptyQuestion(ref);
      const opts = Array.isArray(q.options) ? q.options : ['', '', '', ''];
      return {
        question: q.question || '',
        options: [opts[0] || '', opts[1] || '', opts[2] || '', opts[3] || ''],
        correct: [0, 1, 2, 3].includes(Number(q.correct))
          ? Number(q.correct)
          : 0,
        explanation: q.explanation || '',
        reference: q.reference || ref,
      };
    });

  const loadMonthProgress = useCallback(async (monthNum: number) => {
    setMonthProgressError('');
    const start = `${PLAN_YEAR}-${String(monthNum).padStart(2, '0')}-01`;
    const total = daysInPlanMonth(monthNum);
    const end = `${PLAN_YEAR}-${String(monthNum).padStart(2, '0')}-${String(
      total
    ).padStart(2, '0')}`;
    try {
      const { data, error } = await sb
        .from('daily_quizzes')
        .select('quiz_date,published')
        .gte('quiz_date', start)
        .lte('quiz_date', end);
      if (error) throw error;
      const rows = data || [];
      const publishedCount = rows.filter((x) => x.published).length;
      const draftsCount = rows.filter((x) => !x.published).length;
      const emptyCount = Math.max(0, total - rows.length);
      const percent = Math.round((rows.length / total) * 100);
      setMonthStats({
        published: publishedCount,
        drafts: draftsCount,
        empty: emptyCount,
        total,
        percent,
      });
    } catch (err) {
      setMonthProgressError(
        `Month progress could not load: ${
          err instanceof Error ? err.message : 'Unknown error'
        }`
      );
    }
  }, []);

  const loadQuizForDate = useCallback(
    async (date: string) => {
      if (!date) return;
      const reqId = ++quizLoadRequestRef.current;
      const d = studyPlanForDate(date);
      const ref = d?.chapter || 'Genesis 1';
      setLoadingQuiz(true);
      try {
        const { data, error } = await sb
          .from('daily_quizzes')
          .select('*')
          .eq('quiz_date', date)
          .maybeSingle();
        if (reqId !== quizLoadRequestRef.current) return;
        if (error) throw error;

        setFullPasteText('');
        setPasteStatus(
          'Your existing questions will be replaced when you auto-fill.'
        );

        if (!data) {
          setPublished(false);
          setStatusLabel('Not published');
          setQuestions(resizeQuestions(questionCountRef.current, [], ref));
          setActiveQuestionIndex(0);
          return;
        }

        const nextCount: 10 | 20 = data.questions?.length === 20 ? 20 : 10;
        setQuestionCount(nextCount);
        setPublished(Boolean(data.published));
        setStatusLabel(
          data.published
            ? data.auto_generated
              ? `Published · AI backup (${date})`
              : `Published · scheduled for ${date}`
            : 'Draft · private'
        );
        setQuestions(resizeQuestions(nextCount, data.questions || [], ref));
        setActiveQuestionIndex(0);
      } catch (err) {
        if (reqId === quizLoadRequestRef.current) {
          onNotice(
            `Could not load quiz: ${err instanceof Error ? err.message : 'Error'}`,
            true
          );
        }
      } finally {
        if (reqId === quizLoadRequestRef.current) {
          setLoadingQuiz(false);
        }
      }
    },
    [onNotice]
  );

  useEffect(() => {
    loadQuizForDate(quizDate);
  }, [quizDate, loadQuizForDate]);

  useEffect(() => {
    loadMonthProgress(currentMonth);
  }, [currentMonth, loadMonthProgress]);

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

  const handleCountChange = (nextCount: 10 | 20) => {
    setQuestionCount(nextCount);
    setQuestions((prev) => resizeQuestions(nextCount, prev, assignedChapter));
    setActiveQuestionIndex((prev) => Math.min(prev, nextCount - 1));
  };

  const goToQuestion = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(questionCount - 1, nextIndex));
    if (clamped === activeQuestionIndex) return;
    setSlideDirection(clamped > activeQuestionIndex ? 1 : -1);
    setActiveQuestionIndex(clamped);
  };

  const updateQuestion = (index: number, patch: Partial<QuizQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === index ? { ...q, ...patch } : q))
    );
  };

  const updateOption = (qIndex: number, optIndex: number, value: string) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        const nextOpts = [...q.options];
        nextOpts[optIndex] = value;
        return { ...q, options: nextOpts };
      })
    );
  };

  const applyParsedQuestions = (rawText: string, silentIfInvalid = false) => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      if (!silentIfInvalid) {
        setPasteStatus('Paste your complete list of questions first.');
      }
      return;
    }

    const parsed = parsePastedQuizQuestions(trimmed, assignedChapter);
    const hasRecognizedContent = parsed.questions.some(
      (q) => q.question && q.options.some(Boolean)
    );

    if (!parsed.parsedCount || !hasRecognizedContent) {
      if (!silentIfInvalid) {
        setPasteStatus(
          'No formatted questions found. Use numbered questions (1. ...) with options A–D and Answer lines.'
        );
      }
      return;
    }

    const targetCount: 10 | 20 = parsed.parsedCount > 10 ? 20 : 10;
    setQuestionCount(targetCount);
    setQuestions(resizeQuestions(targetCount, parsed.questions, assignedChapter));
    setActiveQuestionIndex(0);

    const extraNote =
      parsed.incompleteCount > 0
        ? ` ${parsed.incompleteCount} still need missing options.`
        : ' Review the questions below before saving.';

    setPasteStatus(
      `Loaded ${parsed.parsedCount} ${
        parsed.parsedCount === 1 ? 'question' : 'questions'
      } (${parsed.detectedAnswersCount} with answers).${extraNote}`
    );
  };

  const getCleanedQuestions = () =>
    questions.map((q) => ({
      question: q.question.trim(),
      options: q.options.map((o) => o.trim()),
      correct: Number(q.correct),
      explanation: (q.explanation || '').trim(),
      reference: (q.reference || assignedChapter).trim(),
    }));

  const validateForPublish = (cleaned: ReturnType<typeof getCleanedQuestions>) => {
    const firstInvalidIdx = cleaned.findIndex(
      (q) =>
        !q.question ||
        q.options.some((opt) => !opt) ||
        new Set(q.options).size !== 4
    );
    if (firstInvalidIdx !== -1) {
      goToQuestion(firstInvalidIdx);
      onNotice(
        `Before publishing, Question ${firstInvalidIdx + 1} needs a prompt and four different answer options.`,
        true
      );
      return false;
    }
    return true;
  };

  const saveQuiz = async (publishNow: boolean) => {
    if (!plan?.chapter) {
      onNotice('Choose a valid date in the 2027 reading plan.', true);
      return;
    }

    const cleaned = getCleanedQuestions();
    if (publishNow && !validateForPublish(cleaned)) {
      return;
    }

    setSavingMode(publishNow ? 'publish' : 'draft');
    try {
      const { error } = await sb.from('daily_quizzes').upsert(
        {
          quiz_date: quizDate,
          chapter_reference: plan.chapter,
          questions: cleaned,
          published: publishNow,
          auto_generated: false,
          updated_by: adminUserId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'quiz_date' }
      );
      if (error) throw error;

      setPublished(publishNow);
      setStatusLabel(
        publishNow
          ? `Published · scheduled for ${quizDate}`
          : 'Draft · private'
      );
      await loadMonthProgress(currentMonth);
      onQuizzesChanged();
      onAskConfirm({
        tone: 'success',
        title: publishNow ? 'Quiz published' : 'Draft saved',
        message: publishNow
          ? `Bible quiz published and scheduled for ${quizDate}.`
          : 'Bible quiz saved as a private draft.',
        hideCancel: true,
        acceptLabel: 'OK',
        onConfirm: () => {},
      });
    } catch (err) {
      onNotice(
        `Quiz could not be saved: ${err instanceof Error ? err.message : 'Error'}`,
        true
      );
    } finally {
      setSavingMode(null);
    }
  };

  const handleRequestPublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan?.chapter) {
      onNotice('Choose a valid date in the 2027 reading plan.', true);
      return;
    }
    const cleaned = getCleanedQuestions();
    if (!validateForPublish(cleaned)) return;

    onAskConfirm({
      tone: 'primary',
      title: 'Publish this Bible quiz?',
      message: `Are you sure you want to publish this quiz for ${quizDate}? Choose Yes to publish it or No to go back.`,
      cancelLabel: 'No',
      acceptLabel: 'Yes',
      onConfirm: () => saveQuiz(true),
    });
  };

  const handleOpenPreview = () => {
    const formattedDate = new Date(`${quizDate}T00:00:00Z`).toLocaleDateString(
      'en-NG',
      { timeZone: 'UTC', day: 'numeric', month: 'long' }
    );
    onOpenPreview(
      {
        quiz_date: quizDate,
        chapter_reference: assignedChapter,
        questions: getCleanedQuestions(),
        published,
        auto_generated: false,
      },
      `${formattedDate} · ${assignedChapter}`
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Quiz Editor Panel (Matching StudyEditorPage Planner Pattern) */}
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-5 lg:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F] sm:gap-4 sm:pb-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
              Prepare a chapter-specific Bible quiz
            </h2>
            <p className="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
              Choose a month and day to prepare its 10 or 20 multiple-choice questions. Published quizzes remain scheduled for their assigned Africa/Lagos date.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              published
                ? 'text-[#15803D] dark:text-[#6EE7B7]'
                : 'text-[#8B3A0E] dark:text-[#FB923C]'
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>{statusLabel}</span>
          </span>
        </div>

        {/* Date & Chapter Planner Toolbar (Same 4-col pattern as Study Editor) */}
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

        {/* Month Progress Bar (Matching StudyEditorPage) */}
        <div className="mt-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3 dark:border-[#262932] dark:bg-[#101115] sm:mt-5 sm:p-4">
          {monthProgressError ? (
            <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
              {monthProgressError}
            </p>
          ) : monthStats ? (
            <>
              <p className="text-xs text-[#756358] tabular-nums dark:text-[#9CA3AF]">
                <strong className="font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                  {monthStats.published} published
                </strong>{' '}
                · {monthStats.drafts} drafts · {monthStats.empty} not prepared ·{' '}
                {monthStats.total} days in {MONTHS[currentMonth - 1]} ({monthStats.percent}% prepared)
              </p>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E7DCD4] dark:bg-[#262932] sm:mt-2.5">
                <div
                  className="h-full rounded-full bg-[#8B3A0E] transition-all duration-300 dark:bg-[#EA6A2C]"
                  style={{ width: `${monthStats.percent}%` }}
                />
              </div>
            </>
          ) : (
            <p className="text-xs text-[#756358] dark:text-[#9CA3AF]">
              Loading {MONTHS[currentMonth - 1]} progress…
            </p>
          )}
        </div>

        {/* Paste Full Questions Section (Matching Paste Full Study) */}
        <div className="mt-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3.5 dark:border-[#262932] dark:bg-[#101115] sm:mt-5 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">
                Paste full questions
              </h3>
              <p className="text-xs text-[#756358] dark:text-[#9CA3AF]">
                Paste all 10 or 20 questions with options A–D and their answers. Questions and answers will load into the builder below automatically.
              </p>
            </div>
          </div>
          <textarea
            rows={4}
            value={fullPasteText}
            onChange={(e) => setFullPasteText(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData?.getData('text') || '';
              if (pasted.trim()) {
                applyParsedQuestions(pasted, true);
              }
            }}
            placeholder={`1. What did God create on the first day?\nA. Stars\nB. Light\nC. Trees\nD. Animals\nAnswer: B\nReference: ${assignedChapter}\nExplanation: Optional explanation...\n\n2. ...`}
            className="mt-2.5 h-24 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 py-2 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:mt-3 sm:h-40 sm:px-3.5 sm:py-2.5 sm:text-sm"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => applyParsedQuestions(fullPasteText)}
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Auto-fill questions</span>
            </button>
            <span className="text-xs text-[#756358] dark:text-[#9CA3AF]" aria-live="polite">
              {pasteStatus}
            </span>
          </div>
        </div>

        <form onSubmit={handleRequestPublish} className="mt-5 space-y-6">
          {/* Question Count & Selected Date */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-4 dark:border-[#262932] dark:bg-[#101115]">
            <label className="w-full space-y-1.5 sm:w-64">
              <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                Number of questions
              </span>
              <select
                value={questionCount}
                onChange={(e) =>
                  handleCountChange(Number(e.target.value) === 10 ? 10 : 20)
                }
                className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
              >
                <option value={10}>10 questions</option>
                <option value={20}>20 questions</option>
              </select>
            </label>

            <div className="text-xs text-[#756358] tabular-nums dark:text-[#9CA3AF]">
              Selected date:{' '}
              <strong className="font-mono text-[#23150E] dark:text-[#F4F5F7]">
                {quizDate}
              </strong>
              {loadingQuiz ? ' · Loading…' : ''}
            </div>
          </div>

          {/* Single-Question Sliding Stepper */}
          {(() => {
            const safeIdx = Math.min(activeQuestionIndex, questions.length - 1);
            const activeQ = questions[safeIdx] || createEmptyQuestion(assignedChapter);
            const isQuestionComplete = (item: QuizQuestion) => {
              const opts = item.options.map((o) => o.trim());
              return (
                Boolean(item.question.trim()) &&
                opts.every(Boolean) &&
                new Set(opts).size === 4
              );
            };
            const completedCount = questions.filter(isQuestionComplete).length;

            return (
              <div className="space-y-4">
                {/* Compact Stepper Navigator */}
                <div className="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3.5 dark:border-[#262932] dark:bg-[#101115]">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                    <span className="font-display text-xs font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7]">
                      Question {safeIdx + 1} of {questionCount}
                    </span>
                    <span className="text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
                      {completedCount} of {questionCount} completed
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                    {questions.map((item, idx) => {
                      const active = idx === safeIdx;
                      const complete = isQuestionComplete(item);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => goToQuestion(idx)}
                          aria-label={`Go to question ${idx + 1}`}
                          className={`h-8 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                            active
                              ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                              : complete
                                ? 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7] dark:border-[#10B981]/30 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                                : 'border border-[#E7DCD4] bg-white text-[#756358] hover:text-[#23150E] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Animated Single Question Card */}
                <div className="overflow-hidden">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.fieldset
                      key={safeIdx}
                      initial={{ opacity: 0, x: slideDirection * 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: slideDirection * -24 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-4 dark:border-[#262932] dark:bg-[#101115] sm:p-5"
                    >
                      <legend className="px-2 font-display text-xs font-bold tracking-wide text-[#8B3A0E] uppercase dark:text-[#FB923C]">
                        Question {safeIdx + 1} of {questionCount}
                      </legend>

                      <div className="mt-2 space-y-4">
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                            Question prompt
                          </span>
                          <textarea
                            rows={2}
                            value={activeQ.question}
                            onChange={(e) =>
                              updateQuestion(safeIdx, { question: e.target.value })
                            }
                            placeholder={`Enter question ${safeIdx + 1}…`}
                            className="w-full rounded-xl border border-[#E7DCD4] bg-white px-3.5 py-2 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                          />
                        </label>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {['A', 'B', 'C', 'D'].map((letter, optIdx) => (
                            <label key={letter} className="space-y-1">
                              <span className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                                Option {letter}
                              </span>
                              <input
                                type="text"
                                value={activeQ.options[optIdx] || ''}
                                onChange={(e) =>
                                  updateOption(safeIdx, optIdx, e.target.value)
                                }
                                placeholder={`Option ${letter}`}
                                className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                              />
                            </label>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <label className="space-y-1">
                            <span className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                              Correct answer
                            </span>
                            <select
                              value={activeQ.correct}
                              onChange={(e) =>
                                updateQuestion(safeIdx, {
                                  correct: Number(e.target.value),
                                })
                              }
                              className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm font-semibold text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                            >
                              {['A', 'B', 'C', 'D'].map((letter, idx) => (
                                <option key={letter} value={idx}>
                                  Option {letter}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="space-y-1 sm:col-span-2">
                            <span className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                              Bible reference
                            </span>
                            <input
                              type="text"
                              value={activeQ.reference}
                              onChange={(e) =>
                                updateQuestion(safeIdx, { reference: e.target.value })
                              }
                              className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                            />
                          </label>
                        </div>

                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                            Explanation (optional)
                          </span>
                          <textarea
                            rows={2}
                            value={activeQ.explanation || ''}
                            onChange={(e) =>
                              updateQuestion(safeIdx, {
                                explanation: e.target.value,
                              })
                            }
                            placeholder="Optional note explaining why this option is correct"
                            className="w-full rounded-xl border border-[#E7DCD4] bg-white px-3.5 py-2 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                          />
                        </label>
                      </div>
                    </motion.fieldset>
                  </AnimatePresence>
                </div>

                {/* Previous / Next Question Navigation Below Card */}
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={safeIdx === 0}
                    onClick={() => goToQuestion(safeIdx - 1)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-4 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Previous</span>
                  </button>

                  <span className="text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
                    Question {safeIdx + 1} / {questionCount}
                  </span>

                  <button
                    type="button"
                    disabled={safeIdx >= questionCount - 1}
                    onClick={() => goToQuestion(safeIdx + 1)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-45 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Publish Toggle & Actions (Matching StudyEditorPage) */}
          <div className="flex flex-col items-stretch justify-between gap-3.5 border-t border-[#F1E7DF] pt-4 dark:border-[#23262F] sm:flex-row sm:items-center sm:gap-4 sm:pt-5">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="h-4 w-4 rounded border-[#D4C5BA] accent-[#8B3A0E] dark:accent-[#EA6A2C]"
              />
              <span>Publish this quiz for everyone</span>
            </label>

            <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
              <button
                type="button"
                onClick={handleOpenPreview}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-2 sm:px-4 sm:text-sm"
              >
                <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>Preview</span>
              </button>

              <button
                type="button"
                disabled={savingMode !== null}
                onClick={() =>
                  onAskConfirm({
                    tone: 'primary',
                    title: 'Save this Bible quiz draft?',
                    message:
                      'Are you sure you want to save this quiz as a draft? Choose Yes to save it or No to discard this action.',
                    cancelLabel: 'No',
                    acceptLabel: 'Yes',
                    onConfirm: () => saveQuiz(false),
                  })
                }
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-2.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-2 sm:px-4 sm:text-sm"
              >
                <Save className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>{savingMode === 'draft' ? 'Saving…' : 'Save draft'}</span>
              </button>

              <button
                type="submit"
                disabled={savingMode !== null}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#8B3A0E] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:h-10 sm:gap-2 sm:px-5 sm:text-sm"
              >
                <Send className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>
                  {savingMode === 'publish' ? 'Publishing…' : 'Publish'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
};
