import React, { useCallback, useEffect, useState } from 'react';
import { Heart, MessageSquare, Share2, ThumbsUp } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { adminLagosToday, formatShortDate } from '../../lib/readingPlan';
import { EngagementActivityRow } from '../../types/admin';

interface EngagementPageProps {
  onNotice: (message: string, bad?: boolean) => void;
}

export const EngagementPage: React.FC<EngagementPageProps> = ({ onNotice }) => {
  const [date, setDate] = useState(() => adminLagosToday());
  const [loading, setLoading] = useState(false);
  const [counts, setCounts] = useState({
    likes: 0,
    shares: 0,
    comments: 0,
    commentLikes: 0,
  });
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [rows, setRows] = useState<EngagementActivityRow[]>([]);

  const loadEngagement = useCallback(async () => {
    if (!date) {
      onNotice('Choose a date first.', true);
      return;
    }
    setLoading(true);
    try {
      const [likesRes, sharesRes, commentsRes] = await Promise.all([
        sb
          .from('daily_verse_likes')
          .select('id,user_id,verse_date,verse_reference,created_at')
          .eq('verse_date', date)
          .order('created_at', { ascending: false }),
        sb
          .from('daily_verse_shares')
          .select('id,user_id,verse_date,verse_reference,created_at')
          .eq('verse_date', date)
          .order('created_at', { ascending: false }),
        sb
          .from('daily_verse_comments')
          .select('id,user_id,verse_date,verse_reference,created_at,content')
          .eq('verse_date', date)
          .order('created_at', { ascending: false }),
      ]);

      for (const r of [likesRes, sharesRes, commentsRes]) {
        if (r.error) throw r.error;
      }

      const commentIds = (commentsRes.data || []).map((x: any) => x.id);
      const commentLikesRes = commentIds.length
        ? await sb
            .from('daily_verse_comment_likes')
            .select('comment_id')
            .in('comment_id', commentIds)
        : { data: [], error: null };
      if (commentLikesRes.error) throw commentLikesRes.error;

      setCounts({
        likes: (likesRes.data || []).length,
        shares: (sharesRes.data || []).length,
        comments: (commentsRes.data || []).length,
        commentLikes: (commentLikesRes.data || []).length,
      });

      const merged = [
        ...(likesRes.data || []).map((x: any) => ({
          ...x,
          kind: 'Liked the verse',
        })),
        ...(sharesRes.data || []).map((x: any) => ({
          ...x,
          kind: 'Shared the verse',
        })),
        ...(commentsRes.data || []).map((x: any) => ({
          ...x,
          kind: `Commented: ${String(x.content || '').slice(0, 160)}`,
        })),
      ].sort((a, b) =>
        String(b.created_at || '').localeCompare(String(a.created_at || ''))
      );

      const userIds = [
        ...new Set(merged.map((x) => x.user_id).filter(Boolean)),
      ] as string[];
      const profilesRes = userIds.length
        ? await sb
            .from('profiles')
            .select('id,full_name,username')
            .in('id', userIds)
        : { data: [], error: null };
      if (profilesRes.error) throw profilesRes.error;

      const names = new Map(
        (profilesRes.data || []).map((p: any) => [
          p.id,
          p.username || p.full_name || p.id,
        ])
      );

      setRows(
        merged.map((x) => ({
          ...x,
          memberName: names.get(x.user_id) || (x.user_id ? 'Member' : 'Guest'),
        }))
      );
      setLoadedOnce(true);
    } catch (err) {
      onNotice(
        `Engagement could not load: ${err instanceof Error ? err.message : 'Error'}`,
        true
      );
    } finally {
      setLoading(false);
    }
  }, [date, onNotice]);

  useEffect(() => {
    loadEngagement();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kpis = [
    { label: 'Verse likes', value: counts.likes, icon: Heart },
    { label: 'Verse shares', value: counts.shares, icon: Share2 },
    { label: 'Comments', value: counts.comments, icon: MessageSquare },
    { label: 'Comment likes', value: counts.commentLikes, icon: ThumbsUp },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
          <span>Select date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-10 rounded-xl border border-[#E7DCD4] bg-white px-3 text-sm font-normal text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
          />
        </label>
        <button
          type="button"
          onClick={loadEngagement}
          disabled={loading}
          className="inline-flex h-10 items-center rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
        >
          {loading ? 'Loading…' : 'Load engagement'}
        </button>
      </div>

      {/* Equal-Height 4-Column KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <article
              key={item.label}
              className="flex h-full flex-col justify-between rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <div className="mt-4">
                <p className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                  {item.label}
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7]">
                  {loadedOnce ? item.value.toLocaleString() : '—'}
                </p>
              </div>
            </article>
          );
        })}
      </div>

      {/* Engagement Log Table */}
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
        <div className="pb-4">
          <h2 className="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
            Daily verse engagement
          </h2>
          <p className="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
            Select any date to view its separate engagement history.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932]">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Activity</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    Loading engagement…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    No engagement recorded for this date.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr
                    key={`${r.id}-${idx}`}
                    className="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]"
                  >
                    <td className="px-4 py-3 font-semibold text-[#542407] dark:text-[#F4F5F7]">
                      {r.memberName}
                    </td>
                    <td className="max-w-md px-4 py-3 text-[#23150E] dark:text-[#E2E4E9]">
                      {r.kind}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                      {r.verse_date || date}
                    </td>
                    <td className="px-4 py-3 text-[#23150E] dark:text-[#E2E4E9]">
                      {r.verse_reference || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                      {formatShortDate(r.created_at)}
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
