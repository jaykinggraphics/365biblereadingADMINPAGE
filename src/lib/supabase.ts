import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://rziqsnbvitjjhxqofvrb.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_dqL3EKKl3zZdfqhpoBHqwA_WjJntbih';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

export const BIBLE_TRANSLATIONS: Record<string, { name: string; id: string }> = {
  KJV: { name: 'King James Authorised Version', id: 'de4e12af7f28f599-02' },
  NKJV: { name: 'New King James Version', id: '63097d2a0a2f7db3-01' },
  NIV: { name: 'New International Version', id: '78a9f6124f344018-01' },
  CEV: { name: 'Contemporary English Version', id: '555fef9a6cb31151-01' },
  WEB: { name: 'World English Bible', id: '9879dbb7cfe39e4d-04' },
  YORUBA: { name: 'Yoruba Bible', id: 'b8d1feac6e94bd74-01' },
  IGBO: { name: 'Igbo Bible', id: 'a36fc06b086699f1-02' },
  HAUSA: { name: 'Hausa Bible', id: '0ab0c764d56a715d-02' },
};

export const DEFAULT_BIBLE_TRANSLATION = 'NKJV';

export async function adminFetch<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const { data, error } = await sb.functions.invoke('admin-users', {
    body: { action, ...payload },
  });
  if (error) throw error;
  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }
  return data as T;
}

export async function bibleRequest(payload: Record<string, unknown>) {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/bible`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  let result: Record<string, unknown>;
  try {
    result = await response.json();
  } catch {
    throw new Error('The Bible service returned an invalid response.');
  }

  if (!response.ok) {
    throw new Error(
      String(result.error || result.message || 'Unable to retrieve Bible content.')
    );
  }
  return result;
}

export function responseArray(result: Record<string, any>): any[] {
  if (Array.isArray(result?.data)) return result.data;
  if (Array.isArray(result?.data?.books)) return result.data.books;
  if (Array.isArray(result?.data?.chapters)) return result.data.chapters;
  if (Array.isArray(result?.books)) return result.books;
  return [];
}

export function responseObject(result: Record<string, any>): Record<string, any> {
  return result?.data?.id
    ? result.data
    : result?.data?.chapter || result?.data || result;
}
