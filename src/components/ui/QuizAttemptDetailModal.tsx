import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { sb } from '../../lib/supabase';
import {
  fetchDailyQuizCached,
  getCachedDailyQuiz,
} from '../../lib/quizPerformanceCache';
import { DailyQuizRecord, QuizAttemptRow, QuizQuestion } from '../../types/admin';

interface QuizAttemptDetailModalProps {
  open: boolean;
  username: string;
  fullName?: string;
  studyDate: string;
  chapterReference?: string;
  attempts: QuizAttemptRow[];
  onClose: () => void;
  onDeleteAttempt?: (attempt: QuizAttemptRow, label: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed || (!trimmed.startsWith('[') && !trimmed.startsWith('{'))) {
    return value;
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

function normalizeChoiceToIndex(rawChoice: unknown, options: string[]): number | null {
  if (rawChoice === null || rawChoice === undefined || rawChoice === '') {
    return null;
  }

  if (typeof rawChoice === 'number' && Number.isInteger(rawChoice)) {
    return rawChoice >= 0 && rawChoice < 4 ? rawChoice : null;
  }

  if (typeof rawChoice === 'string') {
    const trimmed = rawChoice.trim();
    if (/^[0-3]$/.test(trimmed)) return Number(trimmed);
    const letterIdx = OPTION_LETTERS.indexOf(
      trimmed.toUpperCase() as (typeof OPTION_LETTERS)[number]
    );
    if (letterIdx >= 0) return letterIdx;

    const lower = trimmed.toLowerCase();
    const matchedOpt = options.findIndex(
      (opt) => String(opt || '').trim().toLowerCase() === lower
    );
    if (matchedOpt >= 0) return matchedOpt;
    return null;
  }

  if (typeof rawChoice === 'object') {
    const obj = rawChoice as Record<string, unknown>;
    const candidate =
      obj.selected ??
      obj.selectedIndex ??
      obj.selected_index ??
      obj.picked ??
      obj.answer ??
      obj.choice ??
      obj.userAnswer ??
      obj.user_answer;
    if (candidate !== undefined) {
      return normalizeChoiceToIndex(candidate, options);
    }
  }

  return null;
}

function extractAttemptAnswers(
  attempt: QuizAttemptRow | undefined,
  questions: QuizQuestion[]
): { hasPerQuestionData: boolean; pickedIndices: Array<number | null> } {
  if (!attempt || questions.length === 0) {
    return { hasPerQuestionData: false, pickedIndices: [] };
  }

  const rawSource =
    parseMaybeJson(attempt.answers) ??
    parseMaybeJson(attempt.selected_answers) ??
    parseMaybeJson(attempt.user_answers) ??
    parseMaybeJson(attempt.responses) ??
    parseMaybeJson(attempt.question_results) ??
    parseMaybeJson(attempt.details);

  if (rawSource === null || rawSource === undefined) {
    return { hasPerQuestionData: false, pickedIndices: [] };
  }

  if (Array.isArray(rawSource)) {
    if (rawSource.length === 0) {
      return { hasPerQuestionData: false, pickedIndices: [] };
    }

    const mapped = questions.map((q, idx) => {
      const opts = Array.isArray(q.options) ? q.options : [];
      const byIndexObj = rawSource.find(
        (entry) =>
          entry &&
          typeof entry === 'object' &&
          !Array.isArray(entry) &&
          Number(
            (entry as Record<string, unknown>).questionIndex ??
              (entry as Record<string, unknown>).question_index ??
              (entry as Record<string, unknown>).index
          ) === idx
      );
      const item = byIndexObj !== undefined ? byIndexObj : rawSource[idx];
      return normalizeChoiceToIndex(item, opts);
    });

    const anyFound = mapped.some((v) => v !== null);
    return { hasPerQuestionData: anyFound, pickedIndices: mapped };
  }

  if (typeof rawSource === 'object') {
    const record = rawSource as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 0) {
      return { hasPerQuestionData: false, pickedIndices: [] };
    }
    const mapped = questions.map((q, idx) => {
      const opts = Array.isArray(q.options) ? q.options : [];
      const rawVal =
        record[String(idx)] ??
        record[`q${idx}`] ??
        record[`q${idx + 1}`] ??
        record[String(idx + 1)];
      return normalizeChoiceToIndex(rawVal, opts);
    });
    const anyFound = mapped.some((v) => v !== null);
    return { hasPerQuestionData: anyFound, pickedIndices: mapped };
  }

  return { hasPerQuestionData: false, pickedIndices: [] };
}

function formatAttemptTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const QuizAttemptDetailModal: React.FC<QuizAttemptDetailModalProps> = ({
  open,
  username,
  fullName,
  studyDate,
  chapterReference,
  attempts,
  onClose,
  onDeleteAttempt,
}) => {
  const [selectedAttemptIdx, setSelectedAttemptIdx] = useState(0);
  const [questionFilter, setQuestionFilter] = useState<'all' | 'missed'>('all');
  const [quizRecord, setQuizRecord] = useState<DailyQuizRecord | null>(null);
  const [detailedAttempts, setDetailedAttempts] = useState<
    Record<string, QuizAttemptRow>
  >({});
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [quizError, setQuizError] = useState('');

  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setSelectedAttemptIdx(0);
    setQuestionFilter('all');
  }, [open, studyDate, attempts.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open || !studyDate) return;
    let active = true;

    const cachedQuiz = getCachedDailyQuiz(studyDate);
    if (cachedQuiz !== undefined) {
      setQuizRecord(cachedQuiz);
      setLoadingQuiz(false);
    } else {
      setLoadingQuiz(true);
    }
    setQuizError('');

    const attemptIds = attempts.map((a) => a.id).filter(Boolean);

    (async () => {
      try {
        const [quizData, detailsRes] = await Promise.all([
          fetchDailyQuizCached(studyDate),
          attemptIds.length
            ? sb.from('quiz_attempts').select('*').in('id', attemptIds)
            : Promise.resolve({ data: null, error: null }),
        ]);

        if (!active) return;
        setQuizRecord(quizData);

        if (!detailsRes.error && Array.isArray(detailsRes.data)) {
          const map: Record<string, QuizAttemptRow> = {};
          for (const row of detailsRes.data as QuizAttemptRow[]) {
            if (row?.id) map[row.id] = row;
          }
          setDetailedAttempts(map);
        }
      } catch (err) {
        if (active) {
          setQuizError(
            err instanceof Error ? err.message : 'Unable to load quiz questions.'
          );
          if (cachedQuiz === undefined) setQuizRecord(null);
        }
      } finally {
        if (active) setLoadingQuiz(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [open, studyDate, attempts]);

  const safeAttemptIdx =
    attempts.length > 0 ? Math.min(selectedAttemptIdx, attempts.length - 1) : 0;
  const baseAttempt = attempts[safeAttemptIdx];
  const activeAttempt =
    (baseAttempt?.id && detailedAttempts[baseAttempt.id]) || baseAttempt;

  const questions = useMemo<QuizQuestion[]>(() => {
    return Array.isArray(quizRecord?.questions) ? quizRecord.questions : [];
  }, [quizRecord]);

  const { hasPerQuestionData, pickedIndices } = useMemo(
    () => extractAttemptAnswers(activeAttempt, questions),
    [activeAttempt, questions]
  );

  const missedCountFromAttempt = activeAttempt
    ? Math.max(
        0,
        Number(activeAttempt.total_questions || 0) -
          Number(activeAttempt.correct_answers || 0)
      )
    : 0;

  const missedQuestionsCount = useMemo(() => {
    if (!hasPerQuestionData) return missedCountFromAttempt;
    return questions.filter(
      (q, idx) => pickedIndices[idx] === null || pickedIndices[idx] !== Number(q.correct)
    ).length;
  }, [hasPerQuestionData, missedCountFromAttempt, pickedIndices, questions]);

  const visibleQuestionIndices = useMemo(() => {
    const all = questions.map((_, idx) => idx);
    if (!hasPerQuestionData || questionFilter === 'all') return all;
    return all.filter(
      (idx) =>
        pickedIndices[idx] === null ||
        pickedIndices[idx] !== Number(questions[idx].correct)
    );
  }, [hasPerQuestionData, pickedIndices, questionFilter, questions]);

  if (!open || !activeAttempt) return null;

  const activeAttemptLabel =
    safeAttemptIdx === 0 ? 'Initial attempt' : `Retake ${safeAttemptIdx}`;
  const displayChapter =
    quizRecord?.chapter_reference ||
    activeAttempt.chapter_reference ||
    chapterReference ||
    'Daily Bible Quiz';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quiz-attempt-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E7DCD4] bg-white shadow-2xl dark:border-[#262932] dark:bg-[#16181D]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E7DCD4] px-6 py-5 dark:border-[#262932]">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-[#8B3A0E] dark:text-[#FB923C]">
              Quiz Attempt Review · {studyDate}
            </p>
            <h2
              id="quiz-attempt-modal-title"
              className="mt-1 truncate font-display text-xl font-bold text-[#23150E] dark:text-[#F4F5F7]"
            >
              {username}
              {fullName ? (
                <span className="ml-2 text-sm font-normal text-[#756358] dark:text-[#9CA3AF]">
                  ({fullName})
                </span>
              ) : null}
            </h2>
            <p className="mt-1 text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
              {displayChapter}
              {formatAttemptTime(activeAttempt.created_at)
                ? ` · Submitted ${formatAttemptTime(activeAttempt.created_at)}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close attempt review"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#756358] transition-colors hover:bg-[#F8F3EF] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Attempt Switcher + Summary Strip */}
        <div className="border-b border-[#EFE5DD] bg-[#FAF6F3] px-6 py-4 dark:border-[#23262F] dark:bg-[#101115]">
          {attempts.length > 1 && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {attempts.map((att, idx) => {
                const label = idx === 0 ? 'Initial attempt' : `Retake ${idx}`;
                const active = idx === safeAttemptIdx;
                return (
                  <button
                    key={att.id || idx}
                    type="button"
                    onClick={() => setSelectedAttemptIdx(idx)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold tabular-nums transition-colors ${
                      active
                        ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                        : 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#E2E4E9] dark:hover:bg-[#282C36]'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="opacity-85">({att.score}%)</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
              <div>
                <span className="text-[#756358] dark:text-[#9CA3AF]">Score: </span>
                <strong className="font-display text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">
                  {activeAttempt.score}%
                </strong>
              </div>
              <div>
                <span className="text-[#756358] dark:text-[#9CA3AF]">Correct: </span>
                <strong className="font-semibold text-[#15803D] dark:text-[#6EE7B7]">
                  {activeAttempt.correct_answers}/{activeAttempt.total_questions}
                </strong>
              </div>
              <div>
                <span className="text-[#756358] dark:text-[#9CA3AF]">Missed: </span>
                <strong className="font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                  {missedCountFromAttempt}
                </strong>
              </div>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  activeAttempt.passed
                    ? 'text-[#15803D] dark:text-[#6EE7B7]'
                    : 'text-[#B45309] dark:text-[#FCD34D]'
                }`}
              >
                {activeAttempt.passed ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>PASSED</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>RETAKE NEEDED</span>
                  </>
                )}
              </span>
            </div>

            {onDeleteAttempt && (
              <button
                type="button"
                onClick={() => onDeleteAttempt(activeAttempt, activeAttemptLabel)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {attempts.length > 1
                    ? `Delete ${activeAttemptLabel.toLowerCase()}`
                    : 'Delete attempt'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Questions & Answers Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {loadingQuiz ? (
            <div className="py-12 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
              Loading quiz questions…
            </div>
          ) : quizError ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#B91C1C] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]">
              {quizError}
            </div>
          ) : questions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <HelpCircle className="h-8 w-8 text-[#B0A095]" />
              <p className="mt-3 text-sm text-[#756358] dark:text-[#9CA3AF]">
                No saved quiz questions were found in the quiz bank for {studyDate}.
              </p>
            </div>
          ) : (
            <>
              {hasPerQuestionData ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                    Comparing what <strong className="text-[#23150E] dark:text-[#F4F5F7]">{username}</strong> picked against the correct answers.
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuestionFilter('all')}
                      className={`h-8 rounded-lg border px-3 text-xs font-semibold tabular-nums transition-colors ${
                        questionFilter === 'all'
                          ? 'border-[#8B3A0E] bg-[#8B3A0E] text-white dark:border-[#EA6A2C] dark:bg-[#EA6A2C]'
                          : 'border-[#E7DCD4] bg-[#FAF6F3] text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#E2E4E9] dark:hover:bg-[#282C36]'
                      }`}
                    >
                      All ({questions.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuestionFilter('missed')}
                      className={`h-8 rounded-lg border px-3 text-xs font-semibold tabular-nums transition-colors ${
                        questionFilter === 'missed'
                          ? 'border-[#B91C1C] bg-[#B91C1C] text-white dark:border-[#EF4444] dark:bg-[#EF4444]'
                          : 'border-[#E7DCD4] bg-[#FAF6F3] text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#E2E4E9] dark:hover:bg-[#282C36]'
                      }`}
                    >
                      Missed ({missedQuestionsCount})
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs leading-relaxed text-[#92400E] dark:border-[#F59E0B]/30 dark:bg-[#F59E0B]/10 dark:text-[#FCD34D]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      Per-question picks were not recorded for this attempt
                    </p>
                    <p className="mt-0.5 opacity-90">
                      This record stores the score summary ({activeAttempt.correct_answers} correct,{' '}
                      {missedCountFromAttempt} missed out of {activeAttempt.total_questions}). The day&apos;s quiz questions and correct answers are shown below.
                    </p>
                  </div>
                </div>
              )}

              {visibleQuestionIndices.length === 0 ? (
                <div className="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-6 text-center text-sm text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                  No missed questions in this attempt — every question was answered correctly.
                </div>
              ) : (
                visibleQuestionIndices.map((idx) => {
                  const item = questions[idx];
                  const opts = Array.isArray(item.options) ? item.options : [];
                  const correctIdx = Number(item.correct);
                  const pickedIdx = hasPerQuestionData ? pickedIndices[idx] : null;
                  const isCorrect =
                    hasPerQuestionData && pickedIdx !== null && pickedIdx === correctIdx;
                  const isMissed = hasPerQuestionData && !isCorrect;

                  return (
                    <section
                      key={idx}
                      className={`rounded-xl border p-4 ${
                        isMissed
                          ? 'border-[#FECACA] bg-[#FEF2F2]/55 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/8'
                          : 'border-[#EFE5DD] bg-[#FAF6F3] dark:border-[#262932] dark:bg-[#101115]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h3 className="text-xs font-semibold tracking-wide text-[#8B3A0E] uppercase tabular-nums dark:text-[#FB923C]">
                            Question {idx + 1} of {questions.length}
                          </h3>
                          {hasPerQuestionData && (
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                isCorrect
                                  ? 'text-[#15803D] dark:text-[#6EE7B7]'
                                  : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                              }`}
                            >
                              {isCorrect ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Correct</span>
                                </>
                              ) : (
                                <>
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>
                                    {pickedIdx === null ? 'Missed (no answer)' : 'Missed'}
                                  </span>
                                </>
                              )}
                            </span>
                          )}
                        </div>
                        {item.reference && (
                          <span className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                            {item.reference}
                          </span>
                        )}
                      </div>

                      <p className="mt-2 text-[15px] font-semibold leading-relaxed text-[#23150E] dark:text-[#F4F5F7]">
                        {item.question || 'Untitled question'}
                      </p>

                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {OPTION_LETTERS.map((letter, optIdx) => {
                          const isOptionCorrect = correctIdx === optIdx;
                          const isOptionPicked =
                            hasPerQuestionData && pickedIdx === optIdx;

                          let boxClass =
                            'border-[#E7DCD4] bg-white text-[#23150E] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#E2E4E9]';
                          if (isOptionCorrect) {
                            boxClass =
                              'border-[#86EFAC] bg-[#F0FDF4] font-semibold text-[#166534] dark:border-[#10B981]/35 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]';
                          } else if (isOptionPicked) {
                            boxClass =
                              'border-[#FCA5A5] bg-[#FEF2F2] font-semibold text-[#991B1B] dark:border-[#EF4444]/40 dark:bg-[#EF4444]/15 dark:text-[#FCA5A5]';
                          }

                          return (
                            <div
                              key={letter}
                              className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed ${boxClass}`}
                            >
                              <span className="min-w-0 break-words">
                                <span className="mr-1.5 font-bold">{letter}.</span>
                                {opts[optIdx] || '—'}
                              </span>
                              {isOptionCorrect && isOptionPicked ? (
                                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Picked · Correct</span>
                                </span>
                              ) : isOptionPicked ? (
                                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold">
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>Picked</span>
                                </span>
                              ) : isOptionCorrect ? (
                                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Correct</span>
                                </span>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>

                      {item.explanation && item.explanation.trim() && (
                        <p className="mt-3 border-t border-[#EAE0D8] pt-2.5 text-xs leading-relaxed text-[#756358] dark:border-[#23262F] dark:text-[#9CA3AF]">
                          <strong className="font-semibold text-[#542407] dark:text-[#FB923C]">
                            Explanation:
                          </strong>{' '}
                          {item.explanation}
                        </p>
                      )}
                    </section>
                  );
                })
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
