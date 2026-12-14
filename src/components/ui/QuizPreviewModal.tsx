import React, { useEffect } from 'react';
import { CheckCircle2, HelpCircle, X } from 'lucide-react';
import { DailyQuizRecord } from '../../types/admin';

interface QuizPreviewModalProps {
  open: boolean;
  title: string;
  record: Partial<DailyQuizRecord> | null;
  onClose: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const QuizPreviewModal: React.FC<QuizPreviewModalProps> = ({
  open,
  title,
  record,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !record) return null;

  const questions = Array.isArray(record.questions) ? record.questions : [];
  const statusLabel = record.published ? 'Published' : 'Draft';
  const sourceLabel = record.auto_generated ? 'AI backup' : 'Admin';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quiz-preview-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E7DCD4] bg-white shadow-2xl dark:border-[#262932] dark:bg-[#16181D]">
        <div className="flex items-start justify-between gap-4 border-b border-[#E7DCD4] px-6 py-5 dark:border-[#262932]">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-[#8B3A0E] dark:text-[#FB923C]">
              Daily Word · Quiz Preview
            </p>
            <h2
              id="quiz-preview-title"
              className="mt-1 truncate font-display text-xl font-bold text-[#23150E] dark:text-[#F4F5F7]"
            >
              {title}
            </h2>
            <p className="mt-1 text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
              {questions.length} {questions.length === 1 ? 'question' : 'questions'} ·{' '}
              <span
                className={
                  record.published
                    ? 'font-semibold text-[#15803D] dark:text-[#6EE7B7]'
                    : 'font-semibold text-[#B45309] dark:text-[#FCD34D]'
                }
              >
                {statusLabel}
              </span>{' '}
              · {sourceLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#756358] transition-colors hover:bg-[#F8F3EF] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
          {questions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <HelpCircle className="h-8 w-8 text-[#B0A095]" />
              <p className="mt-3 text-sm text-[#756358] dark:text-[#9CA3AF]">
                No questions entered yet for this quiz.
              </p>
            </div>
          ) : (
            questions.map((item, idx) => {
              const opts = Array.isArray(item.options) ? item.options : [];
              const correctIdx = Number(item.correct);
              return (
                <section
                  key={idx}
                  className="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-4 dark:border-[#262932] dark:bg-[#101115]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold tracking-wide text-[#8B3A0E] uppercase tabular-nums dark:text-[#FB923C]">
                      Question {idx + 1} of {questions.length}
                    </h3>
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
                      const isCorrect = correctIdx === optIdx;
                      return (
                        <div
                          key={letter}
                          className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed ${
                            isCorrect
                              ? 'border-[#86EFAC] bg-[#F0FDF4] font-semibold text-[#166534] dark:border-[#10B981]/35 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                              : 'border-[#E7DCD4] bg-white text-[#23150E] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#E2E4E9]'
                          }`}
                        >
                          <span className="min-w-0 break-words">
                            <span className="mr-1.5 font-bold">{letter}.</span>
                            {opts[optIdx] || '—'}
                          </span>
                          {isCorrect && (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Correct</span>
                            </span>
                          )}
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
        </div>
      </div>
    </div>
  );
};
