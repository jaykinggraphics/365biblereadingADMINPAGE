import { sb } from './supabase';
import { DailyQuizRecord, QuizAttemptRow } from '../types/admin';

export interface CachedProfileName {
  username: string;
  full_name: string;
}

export const QUIZ_ATTEMPT_SUMMARY_COLUMNS =
  'id,user_id,study_date,chapter_reference,total_questions,correct_answers,score,passed,created_at';

const profileMap = new Map<string, CachedProfileName>();
let profilesWarmedAt = 0;
let profilesInFlight: Promise<void> | null = null;

const dayAttemptsCache = new Map<
  string,
  { rows: QuizAttemptRow[]; fetchedAt: number }
>();

const quizBankCache = new Map<string, DailyQuizRecord | null>();

const PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;

export function getCachedProfilesMap(): Map<string, CachedProfileName> {
  return profileMap;
}

export async function ensureProfilesWarm(force = false): Promise<void> {
  const fresh = !force && Date.now() - profilesWarmedAt < PROFILE_CACHE_TTL_MS;
  if (fresh && profileMap.size > 0) return;
  if (profilesInFlight && !force) return profilesInFlight;

  profilesInFlight = (async () => {
    try {
      const { data, error } = await sb
        .from('profiles')
        .select('id,username,full_name')
        .limit(2000);
      if (error) throw error;
      for (const p of (data as Array<{
        id: string;
        username?: string | null;
        full_name?: string | null;
      }>) || []) {
        profileMap.set(p.id, {
          username: p.username || '',
          full_name: p.full_name || '',
        });
      }
      profilesWarmedAt = Date.now();
    } finally {
      profilesInFlight = null;
    }
  })();

  return profilesInFlight;
}

export async function ensureMissingProfiles(userIds: string[]): Promise<void> {
  const missing = [...new Set(userIds.filter((id) => id && !profileMap.has(id)))];
  if (missing.length === 0) return;
  const { data, error } = await sb
    .from('profiles')
    .select('id,username,full_name')
    .in('id', missing);
  if (error) throw error;
  for (const p of (data as Array<{
    id: string;
    username?: string | null;
    full_name?: string | null;
  }>) || []) {
    profileMap.set(p.id, {
      username: p.username || '',
      full_name: p.full_name || '',
    });
  }
}

export function getCachedDayAttempts(date: string): QuizAttemptRow[] | null {
  return dayAttemptsCache.get(date)?.rows || null;
}

export function setCachedDayAttempts(date: string, rows: QuizAttemptRow[]): void {
  dayAttemptsCache.set(date, { rows, fetchedAt: Date.now() });
}

export function invalidateDayAttempts(date?: string): void {
  if (date) {
    dayAttemptsCache.delete(date);
  } else {
    dayAttemptsCache.clear();
  }
}

export async function fetchDayQuizAttempts(
  date: string
): Promise<QuizAttemptRow[]> {
  const { data, error } = await sb
    .from('quiz_attempts')
    .select(QUIZ_ATTEMPT_SUMMARY_COLUMNS)
    .eq('study_date', date)
    .order('created_at', { ascending: true })
    .limit(500);
  if (error) throw error;
  const rows = (data as QuizAttemptRow[]) || [];
  setCachedDayAttempts(date, rows);
  return rows;
}

export function getCachedDailyQuiz(
  date: string
): DailyQuizRecord | null | undefined {
  return quizBankCache.has(date) ? quizBankCache.get(date) : undefined;
}

export function invalidateQuizBankCache(date?: string): void {
  if (date) {
    quizBankCache.delete(date);
  } else {
    quizBankCache.clear();
  }
}

export async function fetchDailyQuizCached(
  date: string
): Promise<DailyQuizRecord | null> {
  if (quizBankCache.has(date)) {
    return quizBankCache.get(date) ?? null;
  }
  const { data, error } = await sb
    .from('daily_quizzes')
    .select('quiz_date,chapter_reference,questions,published,auto_generated')
    .eq('quiz_date', date)
    .maybeSingle();
  if (error) throw error;
  const record = (data as DailyQuizRecord | null) || null;
  quizBankCache.set(date, record);
  return record;
}
