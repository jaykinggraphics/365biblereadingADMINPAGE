import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  Heart,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import { AdminPageId, OverviewStats } from '../../types/admin';
import { lagosFullDateLabel, MONTHS, PLAN_DAYS } from '../../lib/readingPlan';

interface OverviewPageProps {
  stats: OverviewStats | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (page: AdminPageId) => void;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const OverviewPage: React.FC<OverviewPageProps> = ({
  stats,
  loading,
  onRefresh,
  onNavigate,
}) => {
  const [halfYear, setHalfYear] = useState<'H1' | 'H2'>('H1');
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(0);

  const todayFullLabel = useMemo(() => lagosFullDateLabel(), []);

  const monthlyCounts = stats?.monthlyPreparedCounts || Array(12).fill(0);
  const startMonth = halfYear === 'H1' ? 0 : 6;
  const visibleSlice = monthlyCounts.slice(startMonth, startMonth + 6);
  const visibleLabels = SHORT_MONTHS.slice(startMonth, startMonth + 6);

  const activeLocalIdx =
    selectedMonthIdx >= startMonth && selectedMonthIdx < startMonth + 6
      ? selectedMonthIdx - startMonth
      : 0;

  // Build smooth SVG sparkline coordinates across the 6 visible months
  const sparkData = useMemo(() => {
    const maxVal = Math.max(31, ...visibleSlice);
    const width = 280;
    const height = 104;
    const padX = 14;
    const padY = 14;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const points = visibleSlice.map((val, i) => {
      const x = padX + (i / 5) * innerW;
      const ratio = val / maxVal;
      const y = padY + innerH - ratio * innerH;
      return { x, y, val };
    });

    if (points.length === 0) {
      return { linePath: '', areaPath: '', points: [], width, height };
    }

    let linePath = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cx = (p0.x + p1.x) / 2;
      linePath += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }

    const areaPath = `${linePath} L ${points[points.length - 1].x} ${height} L ${points[0].x} ${height} Z`;
    return { linePath, areaPath, points, width, height };
  }, [visibleSlice]);

  const studiesPrepared = stats?.studiesTotal ?? 0;
  const studiesPublished = stats?.studiesPublished ?? 0;
  const readinessPct = Math.min(100, Math.round((studiesPrepared / PLAN_DAYS) * 100));
  const ringRadius = 32;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (readinessPct / 100) * ringCirc;

  const kpiCards = [
    {
      label: 'Total members',
      value: stats ? stats.members.toLocaleString() : '—',
      caption: 'Registered profiles',
      icon: Users,
    },
    {
      label: 'Verse likes',
      value: stats ? stats.likes.toLocaleString() : '—',
      caption: 'All recorded likes',
      icon: Heart,
    },
    {
      label: 'Daily comments',
      value: stats ? stats.comments.toLocaleString() : '—',
      caption: 'All recorded comments',
      icon: MessageSquare,
    },
  ];

  const quickAccessItems: Array<{
    title: string;
    subtitle: string;
    page: AdminPageId;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      title: 'Review members',
      subtitle: 'Accounts & resets',
      page: 'members',
      icon: Users,
    },
    {
      title: 'Prepare daily study',
      subtitle: '2027 reading lessons',
      page: 'studies',
      icon: BookOpen,
    },
    {
      title: 'Moderate comments',
      subtitle: 'Daily verse discussion',
      page: 'comments',
      icon: MessageSquare,
    },
    {
      title: 'Reading activity',
      subtitle: 'Progress & attendance',
      page: 'activity',
      icon: Activity,
    },
  ];

  const communityRows: Array<{
    title: string;
    subtitle: string;
    page: AdminPageId;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      title: 'Public reflections',
      subtitle: 'Review & visibility',
      page: 'community',
      icon: Sparkles,
    },
    {
      title: 'Attendance control',
      subtitle: 'Mark or adjust records',
      page: 'attendance',
      icon: CalendarCheck,
    },
    {
      title: 'Verse engagement',
      subtitle: 'Likes, shares & dates',
      page: 'engagement',
      icon: Heart,
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Subtle Date + Refresh Context Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <p className="text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
          {todayFullLabel} · Africa/Lagos
        </p>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-white px-3 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF5F1] disabled:opacity-60 dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:hover:bg-[#22252D] sm:h-9 sm:gap-2 sm:px-3.5"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Refreshing…' : 'Refresh totals'}</span>
        </button>
      </div>

      {/* Main 12-Column Bento Grid Matching Sample Structure */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-12">
        {/* LEFT / CENTER COLUMN (8 cols) */}
        <div className="flex flex-col gap-4 sm:gap-5 xl:col-span-8">
          {/* Row 1: 3 Equal-Height KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.label}
                  className="flex h-full flex-col justify-between rounded-2xl border border-[#EAE0D8] bg-white p-4 transition-colors dark:border-[#262932] dark:bg-[#16181D] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.03)_inset] sm:p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C] sm:h-9 sm:w-9">
                      <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                    </span>
                    <span className="text-[11px] text-[#9A897E] dark:text-[#737B89] sm:text-xs">
                      {card.caption}
                    </span>
                  </div>
                  <div className="mt-3 sm:mt-4">
                    <p className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                      {card.label}
                    </p>
                    <p className="mt-0.5 font-display text-xl font-bold tracking-tight text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-1 sm:text-2xl">
                      {card.value}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Row 2: Feature Banner Card */}
          <section className="rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.03)_inset] sm:p-6 lg:p-7">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold tracking-wider text-[#8B3A0E] uppercase dark:text-[#FB923C] sm:text-xs">
                365 Bible Reading · 2027
              </p>
              <h2 className="mt-1.5 font-display text-lg font-bold leading-snug text-[#542407] dark:text-[#F4F5F7] sm:mt-2 sm:text-xl lg:text-2xl">
                Helping people stay rooted in God&apos;s Word, one day at a time.
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#756358] dark:text-[#9CA3AF] sm:mt-2.5 sm:text-sm">
                Prepare chapter-based Bible studies, publish daily quizzes, and keep the reading community connected.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('studies')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:h-10 sm:gap-2 sm:px-4 sm:text-sm"
                >
                  <span>Prepare a Bible Study</span>
                  <ArrowUpRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('quizzes')}
                  className="inline-flex h-9 items-center rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10 sm:px-4 sm:text-sm"
                >
                  Quiz Builder
                </button>
              </div>
            </div>
          </section>

          {/* Row 3: Two Equal-Height Bottom Cards */}
          <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2">
            {/* Quick Access Card */}
            <section className="flex h-full flex-col justify-between rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-5">
              <div>
                <div className="flex items-center justify-between pb-3">
                  <h3 className="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">
                    Quick access
                  </h3>
                  <span className="text-xs text-[#9A897E] dark:text-[#737B89]">
                    Shortcuts
                  </span>
                </div>
                <div className="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
                  {quickAccessItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.page}
                        type="button"
                        onClick={() => onNavigate(item.page)}
                        className="group flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors first:pt-1 last:pb-1 sm:py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] transition-colors group-hover:bg-[#8B3A0E] group-hover:text-white dark:bg-[#EA6A2C]/15 dark:text-[#FB923C] dark:group-hover:bg-[#EA6A2C] dark:group-hover:text-white sm:h-9 sm:w-9">
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">
                              {item.title}
                            </p>
                            <p className="truncate text-[11px] text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[#9A897E] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#8B3A0E] dark:group-hover:text-[#FB923C]" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Community & Operations Card */}
            <section className="flex h-full flex-col justify-between rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-5">
              <div>
                <div className="flex items-center justify-between pb-3">
                  <h3 className="font-display text-sm font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-base">
                    Community &amp; operations
                  </h3>
                  <span className="text-xs text-[#9A897E] dark:text-[#737B89]">
                    Moderation
                  </span>
                </div>
                <div className="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
                  {communityRows.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.page}
                        type="button"
                        onClick={() => onNavigate(item.page)}
                        className="group flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors first:pt-1 sm:py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C] sm:h-9 sm:w-9">
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-[#23150E] dark:text-[#F4F5F7] sm:text-sm">
                              {item.title}
                            </p>
                            <p className="truncate text-[11px] text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[#9A897E] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#8B3A0E] dark:group-hover:text-[#FB923C]" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('community')}
                className="mt-3.5 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-4 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:mt-4 sm:h-10"
              >
                <span>View community reflections</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </section>
          </div>
        </div>

        {/* RIGHT COLUMN (4 cols) — Matching Sample's Right Analytics + Stacked Goal Card */}
        <div className="flex flex-col gap-4 sm:gap-5 xl:col-span-4">
          {/* Top Tall Card: Public Reflections + Monthly Prepared Study Sparkline */}
          <section className="flex flex-1 flex-col justify-between rounded-2xl border border-[#EAE0D8] bg-white p-4 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
                  Public reflections
                </span>
                <span className="text-xs text-[#9A897E] dark:text-[#737B89]">
                  Community posts
                </span>
              </div>

              <p className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#542407] tabular-nums dark:text-[#F4F5F7] sm:mt-2 sm:text-3xl">
                {stats ? stats.reflections.toLocaleString() : '—'}
              </p>

              {/* Interactive Half-Year Filter matching Sample's Day/Week/Month/Year Selector */}
              <div className="mt-5 flex items-center justify-between rounded-xl bg-[#FAF6F3] p-1 dark:bg-[#101115]">
                <button
                  type="button"
                  onClick={() => {
                    setHalfYear('H1');
                    setSelectedMonthIdx(0);
                  }}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                    halfYear === 'H1'
                      ? 'bg-white text-[#542407] shadow-xs dark:border dark:border-[#2E323D] dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                      : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                  }`}
                >
                  Jan – Jun
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHalfYear('H2');
                    setSelectedMonthIdx(8);
                  }}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                    halfYear === 'H2'
                      ? 'bg-white text-[#542407] shadow-xs dark:border dark:border-[#2E323D] dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                      : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                  }`}
                >
                  Jul – Dec
                </button>
              </div>

              <p className="mt-4 text-xs text-[#756358] dark:text-[#9CA3AF]">
                {MONTHS[selectedMonthIdx]} prepared studies:{' '}
                <strong className="font-semibold text-[#542407] tabular-nums dark:text-[#F4F5F7]">
                  {monthlyCounts[selectedMonthIdx]}
                </strong>
              </p>
            </div>

            {/* Clean Inline SVG Area Chart */}
            <div className="mt-4">
              <svg
                viewBox={`0 0 ${sparkData.width} ${sparkData.height}`}
                className="h-28 w-full overflow-visible"
                role="img"
                aria-label="Prepared daily Bible studies by month"
              >
                <defs>
                  <linearGradient id="dailyWordSparkFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#E86324" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#E86324" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                {sparkData.areaPath && (
                  <path d={sparkData.areaPath} fill="url(#dailyWordSparkFill)" />
                )}
                {sparkData.linePath && (
                  <path
                    d={sparkData.linePath}
                    fill="none"
                    stroke="#8B3A0E"
                    className="dark:stroke-[#FB923C]"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                  />
                )}
                {sparkData.points[activeLocalIdx] && (
                  <>
                    <line
                      x1={sparkData.points[activeLocalIdx].x}
                      y1={sparkData.points[activeLocalIdx].y}
                      x2={sparkData.points[activeLocalIdx].x}
                      y2={sparkData.height}
                      stroke="#E86324"
                      strokeOpacity="0.45"
                      strokeDasharray="3 3"
                    />
                    <circle
                      cx={sparkData.points[activeLocalIdx].x}
                      cy={sparkData.points[activeLocalIdx].y}
                      r="4.5"
                      fill="#E86324"
                      className="stroke-white dark:stroke-[#16181D]"
                      strokeWidth="2"
                    />
                  </>
                )}
              </svg>

              {/* Month Selector Strip */}
              <div className="mt-2 grid grid-cols-6 gap-1">
                {visibleLabels.map((label, idx) => {
                  const fullIdx = startMonth + idx;
                  const active = selectedMonthIdx === fullIdx;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setSelectedMonthIdx(fullIdx)}
                      className={`rounded-lg py-1 text-center text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#E86324] text-white'
                          : 'text-[#756358] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#22252D] dark:hover:text-[#F4F5F7]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Bottom Stacked Dark-Espresso Goal Card (matching sample's stacked card!) */}
          <div className="pt-2">
            <div
              aria-hidden="true"
              className="mx-7 h-2 rounded-t-2xl bg-[#84370F]/25 dark:bg-[#9A3A10]/25"
            />
            <div
              aria-hidden="true"
              className="mx-3.5 h-2 rounded-t-2xl bg-[#84370F]/50 dark:bg-[#9A3A10]/45"
            />
            <section className="rounded-2xl bg-[#84370F] p-4 text-white shadow-md dark:border dark:border-[#B54B1D]/35 dark:bg-gradient-to-br dark:from-[#9A3A10] dark:to-[#5C2108] sm:p-6">
              <div className="flex items-center justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#F5D6C0] sm:text-xs">
                    2027 Plan Readiness
                  </p>
                  <h3 className="mt-0.5 font-display text-base font-bold text-white sm:mt-1 sm:text-lg">
                    365 Bible Journey
                  </h3>
                  <p className="mt-2 text-[11px] text-[#F5D6C0] tabular-nums sm:mt-3 sm:text-xs">
                    {studiesPrepared} / {PLAN_DAYS} prepared · {studiesPublished} published
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15 sm:mt-2.5">
                    <div
                      className="h-full rounded-full bg-[#F5B084] transition-all duration-300"
                      style={{ width: `${readinessPct}%` }}
                    />
                  </div>
                </div>

                {/* Circular Progress Donut Ring */}
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center sm:h-20 sm:w-20">
                  <svg className="h-16 w-16 -rotate-90 sm:h-20 sm:w-20" viewBox="0 0 80 80" aria-hidden="true">
                    <circle
                      cx="40"
                      cy="40"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.2)"
                      strokeWidth="7"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r={ringRadius}
                      fill="none"
                      stroke="#F5B084"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <span className="absolute font-display text-sm font-bold text-white tabular-nums">
                    {readinessPct}%
                  </span>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
