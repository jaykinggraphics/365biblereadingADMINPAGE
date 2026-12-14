import React, { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, RefreshCw } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { CommunityReflectionRow } from '../../types/admin';

interface CommunityPageProps {
  onNotice: (message: string, bad?: boolean) => void;
}

export const CommunityPage: React.FC<CommunityPageProps> = ({ onNotice }) => {
  const [reflections, setReflections] = useState<CommunityReflectionRow[]>([]);
  const [loading, setLoading] = useState(false);

  const loadCommunity = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await sb
        .from('reflections')
        .select('id,user_id,content,chapter_reference,is_public,created_at')
        .order('created_at', { ascending: false })
        .limit(150);
      if (error) throw error;

      const rows = data || [];
      const userIds = [...new Set(rows.map((x) => x.user_id).filter(Boolean))];
      const reflectionIds = rows.map((x) => x.id);

      const [profilesRes, likesRes] = await Promise.all([
        userIds.length
          ? sb.from('profiles').select('id,username,full_name').in('id', userIds)
          : Promise.resolve({ data: [], error: null }),
        reflectionIds.length
          ? sb
              .from('reflection_likes')
              .select('reflection_id')
              .in('reflection_id', reflectionIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (profilesRes.error) throw profilesRes.error;
      if (likesRes.error) throw likesRes.error;

      const names = new Map(
        (profilesRes.data || []).map((p: any) => [
          p.id,
          p.username || p.full_name || 'Reader',
        ])
      );
      const likes = new Map<string, number>();
      (likesRes.data || []).forEach((l: any) =>
        likes.set(l.reflection_id, (likes.get(l.reflection_id) || 0) + 1)
      );

      setReflections(
        rows.map((x: any) => ({
          ...x,
          authorName: names.get(x.user_id) || 'Reader',
          likesCount: likes.get(x.id) || 0,
        }))
      );
    } catch (err) {
      onNotice(
        err instanceof Error ? err.message : 'Unable to load community reflections.',
        true
      );
    } finally {
      setLoading(false);
    }
  }, [onNotice]);

  useEffect(() => {
    loadCommunity();
  }, [loadCommunity]);

  const toggleVisibility = async (row: CommunityReflectionRow) => {
    try {
      const { error } = await sb
        .from('reflections')
        .update({ is_public: !row.is_public })
        .eq('id', row.id);
      if (error) throw error;
      onNotice('Reflection visibility updated.');
      await loadCommunity();
    } catch (err) {
      onNotice(
        err instanceof Error ? err.message : 'Unable to update visibility.',
        true
      );
    }
  };

  return (
    <section className="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
        <div>
          <h2 className="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
            Community reflections
          </h2>
          <p className="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
            Public written reflections and their visibility.
          </p>
        </div>
        <button
          type="button"
          onClick={loadCommunity}
          disabled={loading}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-4 text-xs font-semibold text-[#23150E] hover:bg-[#F3ECE7] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932]">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
              <th className="px-4 py-3">Reflection</th>
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Chapter</th>
              <th className="px-4 py-3 text-right">Likes</th>
              <th className="px-4 py-3 text-right">Visibility</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                  Loading reflections…
                </td>
              </tr>
            ) : reflections.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                  No reflections found.
                </td>
              </tr>
            ) : (
              reflections.map((row) => (
                <tr
                  key={row.id}
                  className="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]"
                >
                  <td className="max-w-md px-4 py-3 text-[#23150E] dark:text-[#E2E4E9]">
                    {row.content}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#542407] dark:text-[#F4F5F7]">
                    {row.authorName}
                  </td>
                  <td className="px-4 py-3 text-[#756358] dark:text-[#9CA3AF]">
                    {row.chapter_reference || '—'}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                    {row.likesCount}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleVisibility(row)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                        row.is_public
                          ? 'border-[#E7DCD4] bg-white text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                          : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7] dark:border-[#10B981]/30 dark:bg-[#10B981]/15 dark:text-[#6EE7B7]'
                      }`}
                    >
                      {row.is_public ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          <span>Make private</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          <span>Make public</span>
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
