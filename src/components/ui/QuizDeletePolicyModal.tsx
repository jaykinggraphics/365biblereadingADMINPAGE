import React, { useEffect, useState } from 'react';
import { Check, Copy, ShieldAlert, X } from 'lucide-react';

export const QUIZ_ATTEMPTS_DELETE_POLICY_SQL = `grant delete on public.quiz_attempts to authenticated;

drop policy if exists "Daily Word admins delete quiz attempts" on public.quiz_attempts;
create policy "Daily Word admins delete quiz attempts"
  on public.quiz_attempts
  for delete
  to authenticated
  using (public.is_daily_word_admin());`;

interface QuizDeletePolicyModalProps {
  open: boolean;
  onClose: () => void;
}

export const QuizDeletePolicyModal: React.FC<QuizDeletePolicyModalProps> = ({
  open,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(QUIZ_ATTEMPTS_DELETE_POLICY_SQL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quiz-delete-policy-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E7DCD4] bg-white p-6 shadow-2xl dark:border-[#262932] dark:bg-[#16181D]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF0E8] text-[#B45309] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="quiz-delete-policy-title"
                className="font-display text-lg font-semibold text-[#23150E] dark:text-[#F4F5F7]"
              >
                Enable quiz attempt deletion in Supabase
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#756358] transition-colors hover:bg-[#F8F3EF] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#756358] dark:text-[#9CA3AF]">
          Your Supabase database currently allows admins to read{' '}
          <code className="rounded bg-[#FAF6F3] px-1.5 py-0.5 font-mono text-xs text-[#23150E] dark:bg-[#101115] dark:text-[#FB923C]">
            public.quiz_attempts
          </code>{' '}
          but has no admin <strong className="text-[#23150E] dark:text-[#F4F5F7]">DELETE</strong>{' '}
          policy yet. Run this SQL once in{' '}
          <strong className="text-[#23150E] dark:text-[#F4F5F7]">
            Supabase Dashboard → SQL Editor
          </strong>
          :
        </p>

        <pre className="mt-4 overflow-x-auto rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3.5 font-mono text-xs leading-relaxed text-[#23150E] dark:border-[#262932] dark:bg-[#101115] dark:text-[#E2E4E9]">
          {QUIZ_ATTEMPTS_DELETE_POLICY_SQL}
        </pre>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-4 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[#15803D] dark:text-[#6EE7B7]" />
                <span>Copied SQL</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>Copy SQL</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center rounded-xl bg-[#8B3A0E] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};
