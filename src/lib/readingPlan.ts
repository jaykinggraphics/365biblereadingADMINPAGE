export const BIBLE_BOOKS: Array<[string, number]> = [
  ['Genesis', 50],
  ['Exodus', 40],
  ['Leviticus', 27],
  ['Numbers', 36],
  ['Deuteronomy', 34],
  ['Joshua', 24],
  ['Judges', 21],
  ['Ruth', 4],
  ['1 Samuel', 31],
  ['2 Samuel', 24],
  ['1 Kings', 22],
  ['2 Kings', 25],
  ['1 Chronicles', 29],
  ['2 Chronicles', 36],
  ['Ezra', 10],
  ['Nehemiah', 13],
  ['Esther', 10],
  ['Job', 42],
  ['Psalms', 150],
  ['Proverbs', 31],
  ['Ecclesiastes', 12],
  ['Song of Solomon', 8],
  ['Isaiah', 66],
  ['Jeremiah', 52],
  ['Lamentations', 5],
  ['Ezekiel', 48],
  ['Daniel', 12],
  ['Hosea', 14],
  ['Joel', 3],
  ['Amos', 9],
  ['Obadiah', 1],
  ['Jonah', 4],
  ['Micah', 7],
  ['Nahum', 3],
  ['Habakkuk', 3],
  ['Zephaniah', 3],
  ['Haggai', 2],
  ['Zechariah', 14],
  ['Malachi', 4],
  ['Matthew', 28],
  ['Mark', 16],
  ['Luke', 24],
  ['John', 21],
  ['Acts', 28],
  ['Romans', 16],
  ['1 Corinthians', 16],
  ['2 Corinthians', 13],
  ['Galatians', 6],
  ['Ephesians', 6],
  ['Philippians', 4],
  ['Colossians', 4],
  ['1 Thessalonians', 5],
  ['2 Thessalonians', 3],
  ['1 Timothy', 6],
  ['2 Timothy', 4],
  ['Titus', 3],
  ['Philemon', 1],
  ['Hebrews', 13],
  ['James', 5],
  ['1 Peter', 5],
  ['2 Peter', 3],
  ['1 John', 5],
  ['2 John', 1],
  ['3 John', 1],
  ['Jude', 1],
  ['Revelation', 22],
];

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const PLAN_YEAR = 2027;
export const PLAN_DAYS = 365;
export const PLAN_TIME_ZONE = 'Africa/Lagos';

export function getLagosDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: PLAN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const values: Record<string, string> = {};
  parts.forEach((part) => {
    values[part.type] = part.value;
  });

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  };
}

export function adminLagosToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: PLAN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function lagosFullDateLabel(): string {
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'full',
    timeZone: PLAN_TIME_ZONE,
  }).format(new Date());
}

export function formatShortDate(value?: string): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function chapterAt(dayNumber: number): string {
  let remaining = Number(dayNumber);
  if (!Number.isInteger(remaining) || remaining < 1 || remaining > PLAN_DAYS) {
    return 'End of reading plan';
  }
  for (const [book, chapterCount] of BIBLE_BOOKS) {
    if (remaining <= chapterCount) {
      return `${book} ${remaining}`;
    }
    remaining -= chapterCount;
  }
  return 'End of reading plan';
}

export function getPlanDayNumber(year: number, month: number, day: number): number {
  const date = Date.UTC(year, month - 1, day);
  const start = Date.UTC(PLAN_YEAR, 0, 1);
  return Math.floor((date - start) / 86400000) + 1;
}

export function daysInPlanMonth(month: number): number {
  return new Date(Date.UTC(PLAN_YEAR, month, 0)).getUTCDate();
}

export function studyPlanForDate(value?: string) {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (year !== PLAN_YEAR || !month || !day) return null;
  const days = daysInPlanMonth(month);
  const clampedDay = Math.max(1, Math.min(days, day));
  const dayNumber = getPlanDayNumber(PLAN_YEAR, month, clampedDay);
  return {
    mi: month - 1,
    d: clampedDay,
    studyDate: `${PLAN_YEAR}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`,
    dayNumber,
    chapter: chapterAt(dayNumber),
  };
}

export function todayPlanChapter(): { date: string; chapter: string; dayNumber: number } {
  const today = getLagosDate();
  if (today.year === PLAN_YEAR) {
    const dayNumber = getPlanDayNumber(today.year, today.month, today.day);
    return {
      date: `${PLAN_YEAR}-${String(today.month).padStart(2, '0')}-${String(today.day).padStart(2, '0')}`,
      chapter: chapterAt(dayNumber),
      dayNumber,
    };
  }
  return {
    date: `${PLAN_YEAR}-01-01`,
    chapter: chapterAt(1),
    dayNumber: 1,
  };
}

export function parseChapterReference(reference?: string) {
  const m = String(reference || '').match(/^(.+?)\s+(\d+)(?::(\d+))?$/);
  return m
    ? {
        book: m[1].trim(),
        chapter: Number(m[2]),
        verse: Number(m[3] || 1),
      }
    : null;
}
