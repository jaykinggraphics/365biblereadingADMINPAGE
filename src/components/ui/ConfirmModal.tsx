import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, X } from 'lucide-react';
import { ConfirmModalState } from '../../types/admin';

interface ConfirmModalProps {
  modal: ConfirmModalState | null;
  onClose: (closedModal?: ConfirmModalState) => void;
  onError: (message: string) => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  modal,
  onClose,
  onError,
}) => {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose(modal);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal, busy, onClose]);

  if (!modal) return null;

  const tone = modal.tone || 'danger';

  const handleConfirm = async () => {
    const activeModal = modal;
    setBusy(true);
    try {
      await activeModal.onConfirm();
      onClose(activeModal);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Action could not be completed.');
      onClose(activeModal);
    } finally {
      setBusy(false);
    }
  };

  const iconStyles =
    tone === 'success'
      ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
      : tone === 'primary'
        ? 'bg-[#FDF0E8] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
        : 'bg-[#FDF0E8] text-[#B45309] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]';

  const buttonStyles =
    tone === 'danger'
      ? 'bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C]'
      : 'bg-[#8B3A0E] hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose(modal);
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E7DCD4] bg-white p-6 shadow-xl dark:border-[#262932] dark:bg-[#16181D]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconStyles}`}
            >
              {tone === 'success' ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : tone === 'primary' ? (
                <HelpCircle className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
            </div>
            <h3
              id="confirm-modal-title"
              className="font-display text-lg font-semibold text-[#23150E] dark:text-[#F4F5F7]"
            >
              {modal.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onClose(modal)}
            disabled={busy}
            aria-label="Close dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#756358] transition-colors hover:bg-[#F8F3EF] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#756358] dark:text-[#9CA3AF]">
          {modal.message}
        </p>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          {!modal.hideCancel && (
            <button
              type="button"
              onClick={() => onClose(modal)}
              disabled={busy}
              className="h-10 rounded-xl border border-[#E7DCD4] bg-white px-4 text-sm font-medium text-[#23150E] transition-colors hover:bg-[#F8F3EF] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
            >
              {modal.cancelLabel || 'Cancel'}
            </button>
          )}
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy}
            className={`h-10 rounded-xl px-5 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${buttonStyles}`}
          >
            {busy ? 'Processing…' : modal.acceptLabel || 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
};
