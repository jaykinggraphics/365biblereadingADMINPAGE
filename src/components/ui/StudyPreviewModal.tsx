import React, { useEffect } from 'react';
import { BookOpen, X } from 'lucide-react';
import { DailyStudyRecord } from '../../types/admin';
import { formatStudyInlineHtml, formatStudyListItems } from '../../lib/studyFormat';

interface StudyPreviewModalProps {
  open: boolean;
  title: string;
  record: Partial<DailyStudyRecord> | null;
  onClose: () => void;
}

export const StudyPreviewModal: React.FC<StudyPreviewModalProps> = ({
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

  const questions = Array.isArray(record.reflection_questions)
    ? record.reflection_questions
    : [];

  const sections: Array<{ heading: string; body?: string; isList?: boolean }> = [
    { heading: 'Introduction', body: record.introduction },
    { heading: 'Biblical Background', body: record.background },
    {
      heading: 'Key Verse',
      body: [
        record.key_verse_text,
        [record.key_verse_reference, record.key_verse_version].filter(Boolean).join(' · '),
      ]
        .filter(Boolean)
        .join('\n'),
    },
    { heading: 'Study Reflection', body: record.study_reflection },
    { heading: 'Questions for Reflection', body: questions.join('\n'), isList: true },
    { heading: 'Practical Application', body: record.application, isList: true },
    { heading: 'Prayer Point', body: record.prayer_point, isList: true },
  ].filter((s) => Boolean(s.body && s.body.trim()));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="study-preview-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E7DCD4] bg-white shadow-2xl dark:border-[#262932] dark:bg-[#16181D]">
        <div className="flex items-start justify-between gap-4 border-b border-[#E7DCD4] px-6 py-5 dark:border-[#262932]">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-[#8B3A0E] dark:text-[#FB923C]">
              Daily Word · Study Preview
            </p>
            <h2
              id="study-preview-title"
              className="mt-1 truncate font-display text-xl font-bold text-[#23150E] dark:text-[#F4F5F7]"
            >
              {title}
            </h2>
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

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          {sections.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <BookOpen className="h-8 w-8 text-[#B0A095]" />
              <p className="mt-3 text-sm text-[#756358] dark:text-[#9CA3AF]">
                No content entered yet for this daily study.
              </p>
            </div>
          ) : (
            sections.map((section) => {
              const items = section.isList ? formatStudyListItems(section.body || '') : [];
              return (
                <section
                  key={section.heading}
                  className="border-b border-[#F1E7DF] pb-5 last:border-b-0 last:pb-0 dark:border-[#23262F]"
                >
                  <h3 className="text-xs font-semibold tracking-wide text-[#8B3A0E] uppercase dark:text-[#FB923C]">
                    {section.heading}
                  </h3>
                  {section.isList ? (
                    <ol className="mt-2.5 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-[#23150E] dark:text-[#E2E4E9]">
                      {items.map((item, idx) => (
                        <li
                          key={idx}
                          dangerouslySetInnerHTML={{ __html: formatStudyInlineHtml(item) }}
                        />
                      ))}
                    </ol>
                  ) : (
                    <p
                      className="mt-2.5 text-[15px] leading-relaxed text-[#23150E] dark:text-[#E2E4E9]"
                      dangerouslySetInnerHTML={{
                        __html: formatStudyInlineHtml(section.body || ''),
                      }}
                    />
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
