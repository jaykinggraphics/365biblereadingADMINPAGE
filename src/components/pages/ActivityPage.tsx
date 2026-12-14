import React, { useCallback, useEffect, useState } from 'react';
import { BookOpenCheck, CalendarCheck, FileText, HelpCircle, RefreshCw } from 'lucide-react';
import { sb } from '../../lib/supabase';

interface ActivityPageProps {
  onNotice: (message: string, bad?: boolean) => void;
}

interface ActivityTotals {
  progress: number;
  attendance: number;
  notes: number;
  quiz: number;
}

export const ActivityPage: React.FC<ActivityPageProps> = ({ onNotice }) => {
  const [memberUuid, setMemberUuid] = useState('');
  const [totals, setTotals] = useState<ActivityTotals | null>(null);
  const [loading, setLoading] = useState(false);

  const loadActivity = useCallback(async () => {
    setLoading(true);
    const uid = memberUuid.trim();
    const tables: Array<[string, string]> = [
      ['reading_progress', 'Completed readings'],
      ['attendance', 'Attendance records'],
      ['notes', 'Private notes'],
      ['quiz_attempts', 'Quiz attempts'],
    ];

    try {
      const counts = await Promise.all(
        tables.map(async ([table]) => {
          let q = sb.from(table).select('*', { count: 'exact', head: true });
          if (uid) q = q.eq('user_id', uid);
          const { count, error } = await q;
          if (error) throw new Error(`${table}: ${error.message}`);
          return count || 0;
        })
      );

      setTotals({
        progress: counts[0],
        attendance: counts[1],
        notes: counts[2],
        quiz: counts[3],
      });
    } catch (err) {
      onNotice(
        `Activity data could not be fully loaded: ${err instanceof Error ? err.message : 'Error'}`,
        true
      );
    } finally {
      setLoading(false);
    }
  }, [memberUuid, onNotice]);

  useEffect(() => {
    loadActivity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const statCards = [
    {
      label: 'Completed readings',
      value: totals ? totals.progress.toLocaleString() : '—',
      icon: BookOpenCheck,
    },
    {
      label: 'Attendance records',
      value: totals ? totals.attendance.toLocaleString() : '—',
      icon: CalendarCheck,
    },
    {
      label: 'Private notes',
      value: totals ? totals.notes.toLocaleString() : '—',
      icon: FileText,
    },
    {
      label: 'Quiz attempts',
      value: totals ? totals.quiz.toLocaleString() : '—',
      icon: HelpCircle,
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
        <input
          type="text"
          value={memberUuid}
          onChange={(e) => setMemberUuid(e.target.value)}
          placeholder="Filter by member UUID (optional)"
          className="h-9 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-white px-3.5 font-mono text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:h-10 sm:max-w-md sm:flex-1"
        />
        <button
          type="button"
          onClick={loadActivity}
          disabled={loading}
          className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:h-10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh activity</span>
        </button>
      </div>

      {/* Equal-Height 4-Column Stat Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.label}
              className="flex h-full flex-col justify-between rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-5"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C] sm:h-9 sm:w-9">
                <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              </span>
              <div className="mt-3 sm:mt-4">
                <p className="text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
                  {card.label}
                </p>
                <p className="mt-0.5 font-display text-xl font-bold text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-1 sm:text-2xl">
                  {card.value}
                </p>
              </div>
            </article>
          );
        })}
      </div>

      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
        <h2 className="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">
          Activity summary
        </h2>
        <p className="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
          {memberUuid.trim()
            ? `Showing activity totals for member UUID ${memberUuid.trim()}.`
            : 'Counts cover the whole platform unless a member UUID is supplied.'}
        </p>

        {totals && (
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#F1E7DF] pt-4 text-sm dark:border-[#23262F] sm:grid-cols-2">
            {statCards.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-xl bg-[#FAF6F3] px-4 py-3 dark:bg-[#101115]"
              >
                <span className="font-medium text-[#756358] dark:text-[#9CA3AF]">
                  {item.label}
                </span>
                <strong className="font-display font-bold text-[#23150E] tabular-nums dark:text-[#F4F5F7]">
                  {item.value}
                </strong>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
