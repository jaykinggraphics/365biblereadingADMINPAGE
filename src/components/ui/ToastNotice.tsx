import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { ToastNotice } from '../../types/admin';

interface ToastNoticeBarProps {
  notice: ToastNotice | null;
  onDismiss: () => void;
}

export const ToastNoticeBar: React.FC<ToastNoticeBarProps> = ({ notice, onDismiss }) => {
  if (!notice) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition-all ${
        notice.bad
          ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]'
          : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] dark:border-[#10B981]/30 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
      }`}
    >
      <div className="flex items-center gap-2.5">
        {notice.bad ? (
          <AlertCircle className="h-4 w-4 shrink-0" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0" />
        )}
        <span>{notice.message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="rounded-lg p-1 opacity-75 transition-opacity hover:opacity-100"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};
