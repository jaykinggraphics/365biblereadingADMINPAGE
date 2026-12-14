import React, { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { adminLagosToday } from '../../lib/readingPlan';
import { ConfirmModalState, VerseCommentRow } from '../../types/admin';

interface CommentsPageProps {
  onNotice: (message: string, bad?: boolean) => void;
  onAskConfirm: (modal: ConfirmModalState) => void;
}

export const CommentsPage: React.FC<CommentsPageProps> = ({
  onNotice,
  onAskConfirm,
}) => {
  const [dayFilter, setDayFilter] = useState(() => adminLagosToday());
  const [activeMode, setActiveMode] = useState<'date' | 'all'>('all');
  const [comments, setComments] = useState<VerseCommentRow[]>([]);
  const [loading, setLoading] = useState(false);

  const loadComments = useCallback(
    async (day?: string) => {
      setLoading(true);
      setActiveMode(day ? 'date' : 'all');
      try {
        let q = sb
          .from('daily_verse_comments')
          .select('id,user_id,content,verse_date,verse_reference,created_at')
          .order('created_at', { ascending: false })
          .limit(150);
        if (day) q = q.eq('verse_date', day);

        const { data, error } = await q;
        if (error) throw error;

        const rows = data || [];
        const userIds = [...new Set(rows.map((x) => x.user_id).filter(Boolean))];
        const commentIds = rows.map((x) => x.id);

        const [profilesRes, likesRes] = await Promise.all([
          userIds.length
            ? sb.from('profiles').select('id,username,full_name').in('id', userIds)
            : Promise.resolve({ data: [], error: null }),
          commentIds.length
            ? sb
                .from('daily_verse_comment_likes')
                .select('comment_id')
                .in('comment_id', commentIds)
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
          likes.set(l.comment_id, (likes.get(l.comment_id) || 0) + 1)
        );

        setComments(
          rows.map((x: any) => ({
            ...x,
            authorName: names.get(x.user_id) || x.user_id || 'Reader',
            likesCount: likes.get(x.id) || 0,
          }))
        );
      } catch (err) {
        onNotice(
          err instanceof Error ? err.message : 'Unable to load comments.',
          true
        );
      } finally {
        setLoading(false);
      }
    },
    [onNotice]
  );

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  const handleDelete = (id: string) => {
    onAskConfirm({
      title: 'Delete this comment?',
      message: 'This removes the comment and its associated likes.',
      acceptLabel: 'Delete comment',
      onConfirm: async () => {
        const { error } = await sb
          .from('daily_verse_comments')
          .delete()
          .eq('id', id);
        if (error) throw error;
        onNotice('Comment deleted.');
        await loadComments(activeMode === 'date' ? dayFilter : undefined);
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="date"
          value={dayFilter}
          onChange={(e) => setDayFilter(e.target.value)}
          className="h-10 rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
        />
        <button
          type="button"
          onClick={() => loadComments(dayFilter)}
          className="inline-flex h-10 items-center rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
        >
          Load date
        </button>
        <button
          type="button"
          onClick={() => loadComments()}
          className="inline-flex h-10 items-center rounded-xl border border-[#E7DCD4] bg-white px-4 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:hover:bg-[#22252D]"
        >
          Recent comments
        </button>
      </div>

      {/* Comments Table */}
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
              Daily verse discussion
            </h2>
            <p className="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
              Comments, authors and individual comment likes.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#756358] tabular-nums dark:text-[#9CA3AF]">
            {comments.length} comments
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932]">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                <th className="px-4 py-3">Comment</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Verse date</th>
                <th className="px-4 py-3 text-right">Likes</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    Loading comments…
                  </td>
                </tr>
              ) : comments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    No comments for this selection.
                  </td>
                </tr>
              ) : (
                comments.map((c) => (
                  <tr
                    key={c.id}
                    className="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]"
                  >
                    <td className="max-w-md px-4 py-3 text-[#23150E] dark:text-[#E2E4E9]">
                      {c.content}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#542407] dark:text-[#F4F5F7]">
                      {c.authorName}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs tabular-nums text-[#23150E] dark:text-[#E2E4E9]">
                        {c.verse_date || '—'}
                      </p>
                      {c.verse_reference && (
                        <p className="text-xs text-[#756358] dark:text-[#9CA3AF]">
                          {c.verse_reference}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                      {c.likesCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(c.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
