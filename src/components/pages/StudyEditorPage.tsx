import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bold,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  Italic,
  Palette,
  Save,
  Send,
  Wand2,
} from 'lucide-react';
import {
  BIBLE_TRANSLATIONS,
  bibleRequest,
  responseArray,
  responseObject,
  sb,
} from '../../lib/supabase';
import {
  BIBLE_BOOKS,
  daysInPlanMonth,
  MONTHS,
  parseChapterReference,
  PLAN_YEAR,
  studyPlanForDate,
} from '../../lib/readingPlan';
import { cleanPastedList, parsePastedStudy } from '../../lib/studyFormat';
import { ConfirmModalState, DailyStudyRecord } from '../../types/admin';

interface StudyEditorPageProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  adminUserId: string;
  onNotice: (message: string, bad?: boolean) => void;
  onAskConfirm: (modal: ConfirmModalState) => void;
  onOpenPreview: (record: Partial<DailyStudyRecord>, title: string) => void;
  onStudiesChanged: () => void;
}

interface VerseItem {
  number: number;
  text: string;
}

type FormattedFieldKey =
  | 'introduction'
  | 'background'
  | 'studyReflection'
  | 'questions'
  | 'application'
  | 'prayer';

type StudyStepId = FormattedFieldKey | 'keyVerse';

interface StudyStepConfig {
  id: StudyStepId;
  shortLabel: string;
  label: string;
}

const STUDY_STEPS: StudyStepConfig[] = [
  { id: 'introduction', shortLabel: 'Introduction', label: 'Introduction' },
  { id: 'background', shortLabel: 'Background', label: 'Biblical background' },
  {
    id: 'keyVerse',
    shortLabel: 'Verse of the Day',
    label: 'Key verse (Verse of the Day)',
  },
  {
    id: 'studyReflection',
    shortLabel: 'Reflection',
    label: 'Study reflection',
  },
  {
    id: 'questions',
    shortLabel: 'Questions',
    label: 'Questions for reflection',
  },
  {
    id: 'application',
    shortLabel: 'Application',
    label: 'Practical application',
  },
  { id: 'prayer', shortLabel: 'Prayer', label: 'Prayer point' },
];

export const StudyEditorPage: React.FC<StudyEditorPageProps> = ({
  selectedDate,
  onSelectDate,
  adminUserId,
  onNotice,
  onAskConfirm,
  onOpenPreview,
  onStudiesChanged,
}) => {
  const [, yearStr, monthStr, dayStr] =
    selectedDate.match(/^(\d{4})-(\d{2})-(\d{2})$/) || [];
  const currentMonth = Number(monthStr) || 1;
  const currentDay = Number(dayStr) || 1;
  const daysCount = daysInPlanMonth(currentMonth);
  const planDetails = studyPlanForDate(selectedDate);
  const assignedChapter = planDetails?.chapter || 'Genesis 1';

  // Study form state
  const [introduction, setIntroduction] = useState('');
  const [background, setBackground] = useState('');
  const [studyReflection, setStudyReflection] = useState('');
  const [questions, setQuestions] = useState('');
  const [application, setApplication] = useState('');
  const [prayer, setPrayer] = useState('');
  const [published, setPublished] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Not published');
  const [savingMode, setSavingMode] = useState<'draft' | 'publish' | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);

  // Paste full study importer
  const [fullPasteText, setFullPasteText] = useState('');
  const [pasteStatus, setPasteStatus] = useState(
    'Your existing fields will be replaced when you auto-fill.'
  );

  // Month progress
  const [monthStats, setMonthStats] = useState<{
    published: number;
    drafts: number;
    empty: number;
    total: number;
    percent: number;
  } | null>(null);
  const [monthProgressError, setMonthProgressError] = useState('');

  // Key verse lookup state
  const [keyBook, setKeyBook] = useState('Genesis');
  const [keyChapter, setKeyChapter] = useState(1);
  const [keyVerse, setKeyVerse] = useState(1);
  const [keyVersion, setKeyVersion] = useState('NKJV');
  const [keyVerseText, setKeyVerseText] = useState('');
  const [availableVerses, setAvailableVerses] = useState<VerseItem[]>([
    { number: 1, text: '' },
  ]);
  const [loadingVerses, setLoadingVerses] = useState(false);

  const bibleCacheRef = useRef<{
    books: Record<string, any[]>;
    chapters: Record<string, any[]>;
    chapterContent: Record<string, Record<string, any>>;
  }>({ books: {}, chapters: {}, chapterContent: {} });

  const loadRequestRef = useRef(0);
  const verseRequestRef = useRef(0);

  const fieldRefs = useRef<Record<FormattedFieldKey, HTMLTextAreaElement | null>>({
    introduction: null,
    background: null,
    studyReflection: null,
    questions: null,
    application: null,
    prayer: null,
  });

  const fieldValues: Record<FormattedFieldKey, string> = {
    introduction,
    background,
    studyReflection,
    questions,
    application,
    prayer,
  };

  const fieldSetters: Record<FormattedFieldKey, (v: string) => void> = {
    introduction: setIntroduction,
    background: setBackground,
    studyReflection: setStudyReflection,
    questions: setQuestions,
    application: setApplication,
    prayer: setPrayer,
  };

  const getAdminBibleBooks = async (version: string) => {
    if (!bibleCacheRef.current.books[version]) {
      const result = await bibleRequest({
        action: 'books',
        bibleId: BIBLE_TRANSLATIONS[version].id,
      });
      bibleCacheRef.current.books[version] = responseArray(result);
    }
    return bibleCacheRef.current.books[version];
  };

  const getAdminBibleChapters = async (version: string, bookId: string) => {
    const key = `${version}|${bookId}`;
    if (!bibleCacheRef.current.chapters[key]) {
      const result = await bibleRequest({
        action: 'chapters',
        bibleId: BIBLE_TRANSLATIONS[version].id,
        bookId,
      });
      bibleCacheRef.current.chapters[key] = responseArray(result).filter(
        (x) =>
          String(x.number || x.id || '').toLowerCase() !== 'intro' &&
          String(x.number || x.id || '').split('.').pop() !== '0'
      );
    }
    return bibleCacheRef.current.chapters[key];
  };

  const adminChapterNumber = (chapter: any) => {
    if (chapter?.number) return String(chapter.number);
    const m = String(chapter?.id || '').match(/\.(\d+)$/);
    return m ? m[1] : '';
  };

  const fetchKeyVerseChapter = useCallback(
    async (
      version: string,
      bookName: string,
      chapterNo: number,
      wantedVerse: number,
      silent = false
    ) => {
      const reqId = ++verseRequestRef.current;
      setLoadingVerses(true);
      if (!silent) setKeyVerseText('Loading selected chapter…');

      try {
        const books = await getAdminBibleBooks(version);
        if (reqId !== verseRequestRef.current) return;

        const targetBook = books.find(
          (x) =>
            String(x.name)
              .toLowerCase()
              .replace(/[^a-z0-9]/g, '') ===
            bookName.toLowerCase().replace(/[^a-z0-9]/g, '')
        );
        if (!targetBook) {
          throw new Error('This book is not available in the selected translation.');
        }

        const chapters = await getAdminBibleChapters(version, targetBook.id);
        if (reqId !== verseRequestRef.current) return;

        const targetChapter = chapters.find(
          (x) => Number(adminChapterNumber(x)) === chapterNo
        );
        if (!targetChapter) {
          throw new Error('The selected chapter could not be found.');
        }

        const cacheKey = `${version}|${targetChapter.id}`;
        let data = bibleCacheRef.current.chapterContent[cacheKey];
        if (!data) {
          const result = await bibleRequest({
            action: 'chapter',
            bibleId: BIBLE_TRANSLATIONS[version].id,
            chapterId: targetChapter.id,
          });
          data = responseObject(result);
          bibleCacheRef.current.chapterContent[cacheKey] = data;
        }
        if (reqId !== verseRequestRef.current) return;

        const doc = new DOMParser().parseFromString(
          String(data.content || ''),
          'text/html'
        );
        const markers = [
          ...doc.querySelectorAll('span.v,span.verse-number,sup.verse-number'),
        ];

        const verses: VerseItem[] = markers
          .map((marker, index) => {
            let value = '';
            try {
              const range = doc.createRange();
              range.setStartAfter(marker);
              if (markers[index + 1]) range.setEndBefore(markers[index + 1]);
              else range.setEnd(doc.body, doc.body.childNodes.length);
              value = range.toString().replace(/\s+/g, ' ').trim();
            } catch {
              // ignore DOM range errors
            }
            return {
              number: Number(
                (marker.getAttribute('data-number') || marker.textContent || '').trim()
              ),
              text: value,
            };
          })
          .filter((x) => Number.isInteger(x.number) && x.number > 0 && x.text);

        if (!verses.length) {
          throw new Error('Verse numbers could not be read from this chapter.');
        }

        setAvailableVerses(verses);
        const picked = verses.find((v) => v.number === wantedVerse) || verses[0];
        setKeyVerse(picked.number);
        if (!silent) {
          setKeyVerseText(picked.text || 'The selected verse text is unavailable.');
        }
      } catch (err) {
        if (reqId !== verseRequestRef.current) return;
        const msg = err instanceof Error ? err.message : 'Unable to load verse.';
        setAvailableVerses([]);
        if (!silent) {
          setKeyVerseText(`Unable to load this verse: ${msg}`);
        }
        onNotice(`Key verse could not load: ${msg}`, true);
      } finally {
        if (reqId === verseRequestRef.current) setLoadingVerses(false);
      }
    },
    [onNotice]
  );

  const loadMonthProgress = useCallback(async (monthNum: number) => {
    setMonthProgressError('');
    const start = `${PLAN_YEAR}-${String(monthNum).padStart(2, '0')}-01`;
    const total = daysInPlanMonth(monthNum);
    const end = `${PLAN_YEAR}-${String(monthNum).padStart(2, '0')}-${String(total).padStart(
      2,
      '0'
    )}`;
    try {
      const { data, error } = await sb
        .from('daily_studies')
        .select('study_date,published')
        .gte('study_date', start)
        .lte('study_date', end);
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
        `Month progress could not load: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    }
  }, []);

  const loadStudyForDate = useCallback(
    async (date: string) => {
      const reqId = ++loadRequestRef.current;
      const plan = studyPlanForDate(date);
      try {
        const { data, error } = await sb
          .from('daily_studies')
          .select('*')
          .eq('study_date', date)
          .maybeSingle();
        if (reqId !== loadRequestRef.current) return;
        if (error) throw error;

        setFullPasteText('');
        setPasteStatus(
          'Your existing fields will be replaced when you auto-fill.'
        );
        setSlideDirection(1);
        setActiveStepIndex(0);

        if (!data) {
          setIntroduction('');
          setBackground('');
          setStudyReflection('');
          setQuestions('');
          setApplication('');
          setPrayer('');
          setPublished(false);
          setStatusLabel('Not published');
          const parsed = parseChapterReference(plan?.chapter) || {
            book: 'Genesis',
            chapter: 1,
            verse: 1,
          };
          setKeyBook(parsed.book);
          setKeyChapter(parsed.chapter);
          setKeyVerse(1);
          setKeyVersion('NKJV');
          fetchKeyVerseChapter('NKJV', parsed.book, parsed.chapter, 1, false);
          return;
        }

        setIntroduction(data.introduction || '');
        setBackground(data.background || '');
        setStudyReflection(data.study_reflection || '');
        setQuestions(
          Array.isArray(data.reflection_questions)
            ? data.reflection_questions.join('\n')
            : ''
        );
        setApplication(data.application || '');
        setPrayer(data.prayer_point || '');
        setPublished(Boolean(data.published));
        setStatusLabel(
          data.published ? `Published · scheduled for ${date}` : 'Draft · private'
        );

        const parsed = parseChapterReference(data.key_verse_reference) || {
          book: 'Genesis',
          chapter: 1,
          verse: 1,
        };
        const version = BIBLE_TRANSLATIONS[data.key_verse_version]
          ? data.key_verse_version
          : 'NKJV';
        setKeyBook(parsed.book);
        setKeyChapter(parsed.chapter);
        setKeyVerse(parsed.verse);
        setKeyVersion(version);
        setKeyVerseText(data.key_verse_text || '');
        fetchKeyVerseChapter(version, parsed.book, parsed.chapter, parsed.verse, true);
      } catch (err) {
        if (reqId === loadRequestRef.current) {
          onNotice(
            `Could not load this daily study: ${err instanceof Error ? err.message : 'Error'}`,
            true
          );
        }
      }
    },
    [fetchKeyVerseChapter, onNotice]
  );

  useEffect(() => {
    loadStudyForDate(selectedDate);
  }, [selectedDate, loadStudyForDate]);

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
    const d = new Date(`${selectedDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + delta);
    if (d.getUTCFullYear() === PLAN_YEAR) {
      onSelectDate(d.toISOString().slice(0, 10));
    }
  };

  const insertMarkup = (key: FormattedFieldKey, open: string, close: string) => {
    const el = fieldRefs.current[key];
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    if (start === end) return;
    const value = fieldValues[key];
    const selected = value.slice(start, end);
    if (!selected) return;
    const updated = value.slice(0, start) + open + selected + close + value.slice(end);
    fieldSetters[key](updated);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + open.length, start + open.length + selected.length);
    });
  };

  const handleTextareaKeyDown = (
    key: FormattedFieldKey,
    e: React.KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k !== 'b' && k !== 'i') return;
    const el = e.currentTarget;
    if ((el.selectionStart ?? 0) === (el.selectionEnd ?? 0)) return;
    e.preventDefault();
    if (k === 'b') insertMarkup(key, '**', '**');
    if (k === 'i') insertMarkup(key, '*', '*');
  };

  const handleAutoFill = async () => {
    const raw = fullPasteText.trim();
    if (!raw) {
      setPasteStatus('Paste your complete study first.');
      return;
    }
    const parts = parsePastedStudy(raw);
    let filledCount = 0;
    if (parts.introduction) {
      setIntroduction(parts.introduction);
      filledCount++;
    }
    if (parts.background) {
      setBackground(parts.background);
      filledCount++;
    }
    if (parts.reflection) {
      setStudyReflection(parts.reflection);
      filledCount++;
    }
    if (parts.questions) {
      setQuestions(cleanPastedList(parts.questions));
      filledCount++;
    }
    if (parts.application) {
      setApplication(cleanPastedList(parts.application));
      filledCount++;
    }
    if (parts.prayer) {
      setPrayer(cleanPastedList(parts.prayer));
      filledCount++;
    }

    if (!filledCount && !parts.keyVerse) {
      setPasteStatus(
        'No recognised section headings found. Use the headings shown in the placeholder.'
      );
      return;
    }

    if (parts.keyVerse) {
      const refMatch = parts.keyVerse.match(
        /([1-3]?\s*[A-Za-z]+(?:\s+[A-Za-z]+)?)\s+(\d+)[:.](\d+)/
      );
      if (refMatch) {
        const parsedBook = refMatch[1].trim();
        const parsedChapter = Number(refMatch[2]);
        const parsedVerse = Number(refMatch[3]);
        const matchedBook =
          BIBLE_BOOKS.find(
            ([name]) => name.toLowerCase() === parsedBook.toLowerCase()
          )?.[0] || parsedBook;
        setKeyBook(matchedBook);
        setKeyChapter(parsedChapter);
        setKeyVerse(parsedVerse);
        setKeyVersion('NKJV');
        await fetchKeyVerseChapter(
          'NKJV',
          matchedBook,
          parsedChapter,
          parsedVerse,
          false
        );
      } else {
        setPasteStatus(
          'Other sections were filled. Add a Bible reference such as Genesis 2:3 under KEY VERSE to select it automatically.'
        );
        return;
      }
    }

    setPasteStatus(
      `Auto-filled ${filledCount}${
        parts.keyVerse
          ? ' sections, including the key verse.'
          : ' sections. Review the fields before saving.'
      }`
    );
  };

  const keyReference = `${keyBook} ${keyChapter}:${keyVerse}`;

  const goToStep = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(STUDY_STEPS.length - 1, nextIndex));
    if (clamped === activeStepIndex) return;
    setSlideDirection(clamped > activeStepIndex ? 1 : -1);
    setActiveStepIndex(clamped);
  };

  const cleanedKeyVerseText =
    keyVerseText.startsWith('Loading selected chapter') ||
    keyVerseText.startsWith('Unable to load this verse:')
      ? ''
      : keyVerseText.trim();

  const isStepComplete = (stepId: StudyStepId): boolean => {
    switch (stepId) {
      case 'introduction':
        return Boolean(introduction.trim());
      case 'background':
        return Boolean(background.trim());
      case 'keyVerse':
        return Boolean(keyReference.trim() && cleanedKeyVerseText);
      case 'studyReflection':
        return Boolean(studyReflection.trim());
      case 'questions':
        return questions.split('\n').some((x) => x.trim().length > 0);
      case 'application':
        return Boolean(application.trim());
      case 'prayer':
        return Boolean(prayer.trim());
    }
  };

  const saveStudy = async (publishNow: boolean) => {
    if (!planDetails?.chapter || !assignedChapter) {
      onNotice('Choose a valid date and assigned Bible chapter.', true);
      return;
    }

    const questionList = questions
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);

    const missingStepIds: StudyStepId[] = [
      !introduction.trim() ? 'introduction' : null,
      !background.trim() ? 'background' : null,
      !keyReference.trim() || !cleanedKeyVerseText ? 'keyVerse' : null,
      !studyReflection.trim() ? 'studyReflection' : null,
      !questionList.length ? 'questions' : null,
    ].filter((x): x is StudyStepId => x !== null);

    if (publishNow && missingStepIds.length > 0) {
      const firstMissingIdx = STUDY_STEPS.findIndex(
        (step) => step.id === missingStepIds[0]
      );
      if (firstMissingIdx >= 0) goToStep(firstMissingIdx);
      onNotice(
        'Before publishing, complete the introduction, background, key verse, study reflection and at least one reflection question.',
        true
      );
      return;
    }

    setSavingMode(publishNow ? 'publish' : 'draft');
    try {
      const row = {
        study_date: selectedDate,
        chapter_reference: planDetails.chapter,
        introduction: introduction.trim(),
        background: background.trim(),
        key_verse_reference: keyReference.trim(),
        key_verse_text: cleanedKeyVerseText,
        key_verse_version: keyVersion || 'NKJV',
        study_reflection: studyReflection.trim(),
        reflection_questions: questionList,
        application: application.trim(),
        prayer_point: prayer.trim(),
        published: publishNow,
        updated_by: adminUserId,
        updated_at: new Date().toISOString(),
      };

      const { error } = await sb
        .from('daily_studies')
        .upsert(row, { onConflict: 'study_date' });
      if (error) throw error;

      setPublished(publishNow);
      setStatusLabel(
        publishNow
          ? `Published · scheduled for ${selectedDate}`
          : 'Draft · private'
      );
      onNotice(
        publishNow
          ? `Study published and scheduled for ${selectedDate}. Members will only see it on that date (Africa/Lagos time).`
          : 'Study saved as a private draft.'
      );
      await loadMonthProgress(currentMonth);
      onStudiesChanged();
    } catch (err) {
      onNotice(
        `Daily study could not be saved: ${err instanceof Error ? err.message : 'Error'}`,
        true
      );
    } finally {
      setSavingMode(null);
    }
  };

  const handleOpenPreview = () => {
    const formattedDate = new Date(`${selectedDate}T00:00:00Z`).toLocaleDateString(
      'en-NG',
      { timeZone: 'UTC', day: 'numeric', month: 'long' }
    );
    onOpenPreview(
      {
        introduction,
        background,
        key_verse_text: keyVerseText,
        key_verse_reference: keyReference,
        key_verse_version: keyVersion,
        study_reflection: studyReflection,
        reflection_questions: questions
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean),
        application,
        prayer_point: prayer,
      },
      `${formattedDate} · ${assignedChapter}`
    );
  };

  const keyBookMaxChapters =
    BIBLE_BOOKS.find(([name]) => name === keyBook)?.[1] || 1;

  const renderFormattedTextarea = (
    key: FormattedFieldKey,
    label: string,
    rows: number,
    placeholder: string,
    helperText?: string
  ) => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label
            htmlFor={`study-field-${key}`}
            className="text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]"
          >
            {label}
          </label>
          {helperText && (
            <p className="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF]">
              {helperText}
            </p>
          )}
        </div>
        <div
          className="flex items-center gap-1 rounded-lg border border-[#E7DCD4] bg-white p-1 dark:border-[#2F333E] dark:bg-[#16181D]"
          aria-label={`Formatting tools for ${label}`}
        >
          <button
            type="button"
            title="Bold selected text"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insertMarkup(key, '**', '**')}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#542407] transition-colors hover:bg-[#FAF6F3] dark:text-[#E2E4E9] dark:hover:bg-[#22252D]"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Italicise selected text"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insertMarkup(key, '*', '*')}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#542407] transition-colors hover:bg-[#FAF6F3] dark:text-[#E2E4E9] dark:hover:bg-[#22252D]"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <label
            title="Apply text colour to selected text"
            className="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#542407] transition-colors hover:bg-[#FAF6F3] dark:text-[#E2E4E9] dark:hover:bg-[#22252D]"
          >
            <Palette className="h-3.5 w-3.5" />
            <input
              type="color"
              defaultValue="#78370f"
              aria-label={`Choose text colour for ${label}`}
              onChange={(e) =>
                insertMarkup(key, `[[color:${e.target.value}]]`, '[[/color]]')
              }
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
        </div>
      </div>

      <textarea
        id={`study-field-${key}`}
        ref={(el) => {
          fieldRefs.current[key] = el;
        }}
        rows={rows}
        value={fieldValues[key]}
        onChange={(e) => fieldSetters[key](e.target.value)}
        onKeyDown={(e) => handleTextareaKeyDown(key, e)}
        placeholder={placeholder}
        className="min-h-[200px] w-full resize-y rounded-xl border border-[#E7DCD4] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:min-h-[260px] sm:px-4 sm:py-3 sm:text-[15px]"
      />
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-5 lg:p-6">
        {/* Header Row */}
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F] sm:gap-4 sm:pb-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
              Prepare a daily Bible study
            </h2>
            <p className="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
              Choose a date and prepare its chapter-specific lesson. Published lessons remain scheduled for their assigned Africa/Lagos date.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              published
                ? 'text-[#15803D] dark:text-[#6EE7B7]'
                : 'text-[#8B3A0E] dark:text-[#FB923C]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{statusLabel}</span>
          </span>
        </div>

        {/* Date & Chapter Planner Toolbar */}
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
              disabled={selectedDate === `${PLAN_YEAR}-01-01`}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-2 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-1.5 sm:px-3"
            >
              <ChevronLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="sm:hidden">Prev</span>
              <span className="hidden sm:inline">Previous</span>
            </button>
            <button
              type="button"
              onClick={() => handleStepDay(1)}
              disabled={selectedDate === `${PLAN_YEAR}-12-31`}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-[#E7DCD4] bg-white px-2 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:gap-1.5 sm:px-3"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>

        {/* Month Progress Bar */}
        <div className="mt-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3 dark:border-[#262932] dark:bg-[#101115] sm:mt-5 sm:p-4">
          {monthProgressError ? (
            <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]">{monthProgressError}</p>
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

        {/* Paste Full Study Section */}
        <div className="mt-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3.5 dark:border-[#262932] dark:bg-[#101115] sm:mt-5 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">
                Paste full study
              </h3>
              <p className="text-xs text-[#756358] dark:text-[#9CA3AF]">
                Paste your complete study with its section headings. Content will be sorted into the fields below.
              </p>
            </div>
          </div>
          <textarea
            rows={4}
            value={fullPasteText}
            onChange={(e) => setFullPasteText(e.target.value)}
            placeholder={`INTRODUCTION\n...\n\nBIBLICAL BACKGROUND\n...\n\nKEY VERSE\nGenesis 2:...\n\nSTUDY REFLECTION\n...\n\nQUESTIONS FOR REFLECTION\n1. ...\n2. ...\n\nPRACTICAL APPLICATION\n1. ...\n\nPRAYER POINT\n1. ...`}
            className="mt-2.5 h-24 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 py-2 text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:mt-3 sm:h-40 sm:px-3.5 sm:py-2.5 sm:text-sm"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleAutoFill}
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Auto-fill study fields</span>
            </button>
            <span className="text-xs text-[#756358] dark:text-[#9CA3AF]" aria-live="polite">
              {pasteStatus}
            </span>
          </div>
        </div>

        {/* Study Authoring Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveStudy(true);
          }}
          className="mt-6 space-y-6"
        >
          {/* Single-Section Sliding Stepper */}
          {(() => {
            const safeIdx = Math.min(activeStepIndex, STUDY_STEPS.length - 1);
            const activeStep = STUDY_STEPS[safeIdx];
            const completedCount = STUDY_STEPS.filter((step) =>
              isStepComplete(step.id)
            ).length;

            return (
              <div className="space-y-4">
                {/* Compact Stepper Navigator */}
                <div className="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-3.5 dark:border-[#262932] dark:bg-[#101115]">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                    <span className="font-display text-xs font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7]">
                      Step {safeIdx + 1} of {STUDY_STEPS.length} · {activeStep.label}
                    </span>
                    <span className="text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
                      {completedCount} of {STUDY_STEPS.length} completed
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
                    {STUDY_STEPS.map((step, idx) => {
                      const active = idx === safeIdx;
                      const complete = isStepComplete(step.id);
                      return (
                        <button
                          key={step.id}
                          type="button"
                          onClick={() => goToStep(idx)}
                          aria-label={`Go to step ${idx + 1}: ${step.label}`}
                          className={`flex h-9 items-center justify-center rounded-lg px-2 text-xs font-semibold tabular-nums transition-colors ${
                            active
                              ? 'bg-[#8B3A0E] text-white dark:bg-[#EA6A2C]'
                              : complete
                                ? 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7] dark:border-[#10B981]/30 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                                : 'border border-[#E7DCD4] bg-white text-[#756358] hover:text-[#23150E] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                          }`}
                        >
                          <span className="truncate">
                            {idx + 1}. {step.shortLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Animated Single Section Card */}
                <div className="overflow-hidden">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.fieldset
                      key={activeStep.id}
                      initial={{ opacity: 0, x: slideDirection * 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: slideDirection * -24 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-4 dark:border-[#262932] dark:bg-[#101115] sm:p-6"
                    >
                      <legend className="px-2 font-display text-xs font-bold tracking-wide text-[#8B3A0E] uppercase dark:text-[#FB923C]">
                        Step {safeIdx + 1} of {STUDY_STEPS.length} · {activeStep.label}
                      </legend>

                      <div className="mt-2">
                        {activeStep.id === 'introduction' &&
                          renderFormattedTextarea(
                            'introduction',
                            'Introduction',
                            11,
                            "Write the introduction that will appear under Today's chapter...",
                            "Opens Today's chapter with context and sets the tone for the reading."
                          )}

                        {activeStep.id === 'background' &&
                          renderFormattedTextarea(
                            'background',
                            'Biblical background',
                            11,
                            'Add any historical or biblical background you want members to understand...',
                            'Share setting, author, audience, or historical context for the passage.'
                          )}

                        {activeStep.id === 'keyVerse' && (
                          <div className="space-y-4">
                            <div>
                              <h3 className="text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">
                                Key verse (Verse of the Day)
                              </h3>
                              <p className="mt-0.5 text-xs text-[#756358] dark:text-[#9CA3AF]">
                                Choose book, chapter, verse and translation. This verse loads automatically and becomes the Verse of the Day.
                              </p>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              <label className="space-y-1">
                                <span className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                                  Book
                                </span>
                                <select
                                  value={keyBook}
                                  onChange={(e) => {
                                    const nextBook = e.target.value;
                                    setKeyBook(nextBook);
                                    setKeyChapter(1);
                                    setKeyVerse(1);
                                    fetchKeyVerseChapter(
                                      keyVersion,
                                      nextBook,
                                      1,
                                      1,
                                      false
                                    );
                                  }}
                                  className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                                >
                                  {BIBLE_BOOKS.map(([book]) => (
                                    <option key={book} value={book}>
                                      {book}
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="space-y-1">
                                <span className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                                  Chapter
                                </span>
                                <select
                                  value={keyChapter}
                                  onChange={(e) => {
                                    const nextCh = Number(e.target.value);
                                    setKeyChapter(nextCh);
                                    setKeyVerse(1);
                                    fetchKeyVerseChapter(
                                      keyVersion,
                                      keyBook,
                                      nextCh,
                                      1,
                                      false
                                    );
                                  }}
                                  className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                                >
                                  {Array.from(
                                    { length: keyBookMaxChapters },
                                    (_, i) => (
                                      <option key={i + 1} value={i + 1}>
                                        {i + 1}
                                      </option>
                                    )
                                  )}
                                </select>
                              </label>

                              <label className="space-y-1">
                                <span className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                                  Verse
                                </span>
                                <select
                                  value={keyVerse}
                                  disabled={loadingVerses || availableVerses.length === 0}
                                  onChange={(e) => {
                                    const nextV = Number(e.target.value);
                                    setKeyVerse(nextV);
                                    const found = availableVerses.find(
                                      (v) => v.number === nextV
                                    );
                                    if (found) setKeyVerseText(found.text);
                                  }}
                                  className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none disabled:opacity-60 dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                                >
                                  {availableVerses.length === 0 ? (
                                    <option value="">Unavailable</option>
                                  ) : (
                                    availableVerses.map((v) => (
                                      <option key={v.number} value={v.number}>
                                        Verse {v.number}
                                      </option>
                                    ))
                                  )}
                                </select>
                              </label>

                              <label className="space-y-1">
                                <span className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                                  Translation
                                </span>
                                <select
                                  value={keyVersion}
                                  onChange={(e) => {
                                    const nextVer = e.target.value;
                                    setKeyVersion(nextVer);
                                    fetchKeyVerseChapter(
                                      nextVer,
                                      keyBook,
                                      keyChapter,
                                      keyVerse,
                                      false
                                    );
                                  }}
                                  className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                                >
                                  {Object.keys(BIBLE_TRANSLATIONS).map((k) => (
                                    <option key={k} value={k}>
                                      {k}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>

                            <label className="block space-y-1.5">
                              <span className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                                Key verse text ({keyReference} · {keyVersion})
                              </span>
                              <textarea
                                rows={7}
                                readOnly
                                value={keyVerseText}
                                placeholder="The selected Bible verse will appear here automatically."
                                className="min-h-[180px] w-full rounded-xl border border-[#E7DCD4] bg-white px-4 py-3 text-[15px] leading-relaxed text-[#23150E] dark:border-[#2F333E] dark:bg-[#16181D] dark:text-[#F4F5F7]"
                              />
                            </label>
                          </div>
                        )}

                        {activeStep.id === 'studyReflection' &&
                          renderFormattedTextarea(
                            'studyReflection',
                            'Study reflection',
                            12,
                            'Write your study reflection for this chapter...',
                            'Main teaching and spiritual insights drawn from the passage.'
                          )}

                        {activeStep.id === 'questions' &&
                          renderFormattedTextarea(
                            'questions',
                            'Questions for reflection',
                            10,
                            'Write one question per line. These will appear as numbered questions.',
                            'Write one question per line — they are automatically numbered for readers.'
                          )}

                        {activeStep.id === 'application' &&
                          renderFormattedTextarea(
                            'application',
                            'Practical application',
                            10,
                            'How should readers put this passage into practice?',
                            'Concrete daily takeaways readers can apply right away.'
                          )}

                        {activeStep.id === 'prayer' &&
                          renderFormattedTextarea(
                            'prayer',
                            'Prayer point',
                            10,
                            'Write a prayer point based on this chapter...',
                            'Closing prayer prompt aligned with the study.'
                          )}
                      </div>
                    </motion.fieldset>
                  </AnimatePresence>
                </div>

                {/* Previous / Next Section Navigation Below Card */}
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={safeIdx === 0}
                    onClick={() => goToStep(safeIdx - 1)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-4 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-45 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Previous</span>
                  </button>

                  <span className="text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
                    Step {safeIdx + 1} / {STUDY_STEPS.length}
                  </span>

                  <button
                    type="button"
                    disabled={safeIdx >= STUDY_STEPS.length - 1}
                    onClick={() => goToStep(safeIdx + 1)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-45 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Publish Toggle & Actions */}
          <div className="flex flex-col items-stretch justify-between gap-3.5 border-t border-[#F1E7DF] pt-4 dark:border-[#23262F] sm:flex-row sm:items-center sm:gap-4 sm:pt-5">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="h-4 w-4 rounded border-[#D4C5BA] accent-[#8B3A0E] dark:accent-[#EA6A2C]"
              />
              <span>Publish this study for everyone</span>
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
                    title: 'Save this Bible study draft?',
                    message:
                      'Are you sure you want to save this study as a draft? Choose Yes to save it or No to discard this action.',
                    cancelLabel: 'No',
                    acceptLabel: 'Yes',
                    onConfirm: () => saveStudy(false),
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
