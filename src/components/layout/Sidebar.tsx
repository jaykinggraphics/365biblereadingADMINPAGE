import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  CalendarCheck,
  ChevronDown,
  FileText,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  LayoutDashboard,
  Library,
  ListChecks,
  MessageSquare,
  PenLine,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { AdminPageId } from '../../types/admin';

interface SidebarProps {
  activePage: AdminPageId;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (page: AdminPageId) => void;
}

interface NavItemConfig {
  id: AdminPageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PEOPLE_ITEMS: NavItemConfig[] = [
  { id: 'members', label: 'Members', icon: Users },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
  { id: 'comments', label: 'Daily comments', icon: MessageSquare },
  { id: 'community', label: 'Community', icon: Sparkles },
];

const INSIGHT_ITEMS: NavItemConfig[] = [
  { id: 'activity', label: 'Reading & attendance', icon: Activity },
  { id: 'engagement', label: 'Verse engagement', icon: Heart },
  { id: 'records', label: 'Notes & quiz records', icon: FileText },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  mobileOpen,
  onCloseMobile,
  onNavigate,
}) => {
  const [studyMenuOpen, setStudyMenuOpen] = useState(false);
  const [quizMenuOpen, setQuizMenuOpen] = useState(false);
  const isStudySection = activePage === 'studies' || activePage === 'prepared-studies';
  const isQuizSection =
    activePage === 'quizzes' ||
    activePage === 'prepared-quizzes' ||
    activePage === 'quiz-performance';

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const renderSectionHeader = (label: string) => (
    <div className="mb-1 px-1 lg:mb-1.5">
      <span className="inline-flex items-center rounded-lg border border-[#E4D8CE] bg-[#F6EFE9] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#6A5A50] uppercase dark:border-[#2A2E39] dark:bg-[#191C23] dark:text-[#A1A9B8] lg:px-3 lg:py-1 lg:text-[11px]">
        {label}
      </span>
    </div>
  );

  const handleSelect = (page: AdminPageId) => {
    onNavigate(page);
    onCloseMobile();
  };

  const renderNavButton = (item: NavItemConfig) => {
    const Icon = item.icon;
    const isActive = activePage === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelect(item.id)}
        className={`group relative flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors lg:gap-3 lg:px-3.5 lg:py-2.5 lg:text-sm ${
          isActive
            ? 'bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
            : 'text-[#6A5A50] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#1B1D24] dark:hover:text-[#F4F5F7]'
        }`}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[#8B3A0E] dark:bg-[#EA6A2C] lg:h-5"
          />
        )}
        <Icon
          className={`h-4 w-4 shrink-0 transition-colors lg:h-[18px] lg:w-[18px] ${
            isActive
              ? 'text-[#8B3A0E] dark:text-[#FB923C]'
              : 'text-[#96867B] group-hover:text-[#23150E] dark:text-[#737B89] dark:group-hover:text-[#F4F5F7]'
          }`}
        />
        <span className="truncate whitespace-nowrap">{item.label}</span>
      </button>
    );
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[204px] max-w-[65vw] shrink-0 flex-col border-r border-[#EAE0D8] bg-white transition-transform duration-200 ease-out dark:border-[#23262F] dark:bg-[#111317] sm:w-[232px] lg:sticky lg:top-0 lg:h-screen lg:w-[256px] lg:max-w-none lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between px-4 pb-2.5 pt-4 lg:px-6 lg:pb-4 lg:pt-6">
          <button
            type="button"
            onClick={() => handleSelect('overview')}
            className="flex items-center focus:outline-none"
            aria-label="Daily Word Overview"
          >
            <img
              src="/assets/logo2.png"
              alt="Daily Word"
              className="block h-7 w-auto object-contain dark:hidden lg:h-9"
            />
            <img
              src="/assets/logo1.png"
              alt="Daily Word"
              className="hidden h-7 w-auto object-contain dark:block lg:h-9"
            />
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#756358] hover:bg-[#F8F3EF] dark:text-[#9CA3AF] dark:hover:bg-[#1B1E25] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-3.5 overflow-y-auto px-2.5 py-1.5 lg:space-y-5 lg:px-3.5 lg:py-2" aria-label="Admin navigation">
          {/* Overview */}
          <div className="space-y-1">
            {renderNavButton({ id: 'overview', label: 'Overview', icon: LayoutDashboard })}
          </div>

          {/* Content Group */}
          <div className="space-y-1">
            {renderSectionHeader('Content')}

            {/* Collapsible Daily Bible Study Menu */}
            <div>
              <button
                type="button"
                onClick={() => setStudyMenuOpen((prev) => !prev)}
                aria-expanded={studyMenuOpen}
                className={`group relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors lg:px-3.5 lg:py-2.5 lg:text-sm ${
                  isStudySection
                    ? 'bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
                    : 'text-[#6A5A50] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#1B1D24] dark:hover:text-[#F4F5F7]'
                }`}
              >
                {isStudySection && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[#8B3A0E] dark:bg-[#EA6A2C] lg:h-5"
                  />
                )}
                <span className="flex min-w-0 items-center gap-2.5 lg:gap-3">
                  <BookOpen
                    className={`h-4 w-4 shrink-0 lg:h-[18px] lg:w-[18px] ${
                      isStudySection
                        ? 'text-[#8B3A0E] dark:text-[#FB923C]'
                        : 'text-[#96867B] group-hover:text-[#23150E] dark:text-[#737B89] dark:group-hover:text-[#F4F5F7]'
                    }`}
                  />
                  <span className="truncate whitespace-nowrap">Daily Bible Study</span>
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 lg:h-4 lg:w-4 ${
                    studyMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {studyMenuOpen && (
                <div className="mt-1 space-y-0.5 pl-4 pr-1 lg:pl-6">
                  <button
                    type="button"
                    onClick={() => handleSelect('studies')}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                      activePage === 'studies'
                        ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                        : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                    }`}
                  >
                    <PenLine className="h-3.5 w-3.5 shrink-0 opacity-85" />
                    <span className="truncate whitespace-nowrap">Create &amp; Publish</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelect('prepared-studies')}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                      activePage === 'prepared-studies'
                        ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                        : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                    }`}
                  >
                    <Library className="h-3.5 w-3.5 shrink-0 opacity-85" />
                    <span className="truncate whitespace-nowrap">Prepared Studies</span>
                  </button>
                </div>
              )}
            </div>

            {/* Collapsible Bible Quiz Builder Menu */}
            <div>
              <button
                type="button"
                onClick={() => setQuizMenuOpen((prev) => !prev)}
                aria-expanded={quizMenuOpen}
                className={`group relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors lg:px-3.5 lg:py-2.5 lg:text-sm ${
                  isQuizSection
                    ? 'bg-[#FAF3EE] text-[#8B3A0E] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]'
                    : 'text-[#6A5A50] hover:bg-[#FAF6F3] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:bg-[#1B1D24] dark:hover:text-[#F4F5F7]'
                }`}
              >
                {isQuizSection && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[#8B3A0E] dark:bg-[#EA6A2C] lg:h-5"
                  />
                )}
                <span className="flex min-w-0 items-center gap-2.5 lg:gap-3">
                  <HelpCircle
                    className={`h-4 w-4 shrink-0 lg:h-[18px] lg:w-[18px] ${
                      isQuizSection
                        ? 'text-[#8B3A0E] dark:text-[#FB923C]'
                        : 'text-[#96867B] group-hover:text-[#23150E] dark:text-[#737B89] dark:group-hover:text-[#F4F5F7]'
                    }`}
                  />
                  <span className="truncate whitespace-nowrap">Bible Quiz Builder</span>
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 lg:h-4 lg:w-4 ${
                    quizMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {quizMenuOpen && (
                <div className="mt-1 space-y-0.5 pl-4 pr-1 lg:pl-6">
                  <button
                    type="button"
                    onClick={() => handleSelect('quizzes')}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                      activePage === 'quizzes'
                        ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                        : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                    }`}
                  >
                    <PenLine className="h-3.5 w-3.5 shrink-0 opacity-85" />
                    <span className="truncate whitespace-nowrap">Create &amp; Publish</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelect('prepared-quizzes')}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                      activePage === 'prepared-quizzes'
                        ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                        : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                    }`}
                  >
                    <ListChecks className="h-3.5 w-3.5 shrink-0 opacity-85" />
                    <span className="truncate whitespace-nowrap">Prepared Quizzes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelect('quiz-performance')}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[13px] ${
                      activePage === 'quiz-performance'
                        ? 'bg-[#F5E8DF] text-[#8B3A0E] dark:bg-[#EA6A2C]/18 dark:text-[#FB923C]'
                        : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5 shrink-0 opacity-85" />
                    <span className="truncate whitespace-nowrap">Quiz Performance</span>
                  </button>
                </div>
              )}
            </div>

            {renderNavButton({ id: 'homepage', label: 'Homepage image', icon: ImageIcon })}
          </div>

          {/* People Group */}
          <div className="space-y-1">
            {renderSectionHeader('People')}
            {PEOPLE_ITEMS.map(renderNavButton)}
          </div>

          {/* Insights Group */}
          <div className="space-y-1">
            {renderSectionHeader('Insights')}
            {INSIGHT_ITEMS.map(renderNavButton)}
          </div>
        </nav>

        {/* Bottom Warm Promo Card */}
        <div className="p-3 lg:p-4">
          <div className="relative overflow-hidden rounded-xl bg-[#F9D8C2] p-3 text-center dark:border dark:border-[#4D2C1C] dark:bg-gradient-to-b dark:from-[#261913] dark:to-[#181414] lg:rounded-2xl lg:p-4">
            <p className="font-display text-xs font-bold text-[#23150E] dark:text-[#F4F5F7] lg:text-sm">
              2027 Reading Plan
            </p>
            <p className="mt-0.5 text-[11px] text-[#6B442E] dark:text-[#C5B3A7] lg:mt-1 lg:text-xs">
              365 chapters · Genesis to Revelation
            </p>
            <button
              type="button"
              onClick={() => handleSelect('studies')}
              className="mt-2.5 inline-flex h-8 w-full items-center justify-center rounded-lg bg-[#8B3A0E] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#702D09] dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] lg:mt-3.5 lg:h-9 lg:rounded-xl lg:px-3 lg:text-xs"
            >
              Prepare Study
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
