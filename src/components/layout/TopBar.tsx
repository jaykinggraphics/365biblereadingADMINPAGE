import React, { useMemo, useState } from 'react';
import { Menu, Moon, Search, Sun, User } from 'lucide-react';
import { AdminPageId, AdminRole, ThemeMode } from '../../types/admin';

interface TopBarProps {
  activePage: AdminPageId;
  theme: ThemeMode;
  adminEmail: string;
  adminRole: AdminRole;
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  onNavigate: (page: AdminPageId) => void;
}

const PAGE_TITLES: Record<AdminPageId, string> = {
  overview: 'Welcome to Daily Word',
  studies: 'Create & Publish Bible Study',
  'prepared-studies': 'Prepared Bible Studies',
  quizzes: 'Create & Publish Bible Quiz',
  'prepared-quizzes': 'Prepared Bible Quizzes',
  'quiz-performance': 'Quiz Performance',
  homepage: 'Homepage Image',
  members: 'Member Accounts',
  attendance: 'Attendance Management',
  comments: 'Daily Verse Comments',
  community: 'Community Reflections',
  activity: 'Reading & Attendance',
  engagement: 'Verse Engagement',
  records: 'Notes & Quiz Records',
  'admin-settings': 'Administrator Settings',
};

const QUICK_JUMP_ITEMS: Array<{ id: AdminPageId; label: string; keywords: string }> = [
  { id: 'overview', label: 'Overview', keywords: 'dashboard home stats summary' },
  { id: 'studies', label: 'Create & Publish Bible Study', keywords: 'lesson chapter editor write' },
  { id: 'prepared-studies', label: 'Prepared Bible Studies', keywords: 'list draft published studies' },
  { id: 'quizzes', label: 'Create & Publish Bible Quiz', keywords: 'questions answers test quiz builder' },
  { id: 'prepared-quizzes', label: 'Prepared Bible Quizzes', keywords: 'list draft published quizzes edit delete view' },
  { id: 'quiz-performance', label: 'Quiz Performance', keywords: 'scores retakes attempts members day results' },
  { id: 'homepage', label: 'Homepage Image', keywords: 'hero banner photo cover' },
  { id: 'members', label: 'Members', keywords: 'users accounts profiles email reset' },
  { id: 'attendance', label: 'Attendance Management', keywords: 'mark delete streak attendance' },
  { id: 'comments', label: 'Daily Comments', keywords: 'discussion moderation' },
  { id: 'community', label: 'Community Reflections', keywords: 'public private posts' },
  { id: 'activity', label: 'Reading & Attendance', keywords: 'progress counts totals' },
  { id: 'engagement', label: 'Verse Engagement', keywords: 'likes shares comments' },
  { id: 'records', label: 'Notes & Quiz Records', keywords: 'private notes scores attempts' },
  { id: 'admin-settings', label: 'Admin Settings', keywords: 'account sign out theme' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activePage,
  theme,
  adminEmail,
  adminRole,
  onToggleTheme,
  onOpenMobileMenu,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const matches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return QUICK_JUMP_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [searchQuery]);

  const roleLabel = adminRole === 'super_admin' ? 'Super Admin' : 'Admin';
  const initials = (adminEmail || 'AD').slice(0, 2).toUpperCase();

  return (
    <header className="flex items-center justify-between gap-2 pb-4 sm:gap-4 sm:pb-6">
      {/* Left Greeting + Page Title */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E7DCD4] bg-white text-[#23150E] transition-colors hover:bg-[#FAF5F1] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:hover:bg-[#22252D] sm:h-10 sm:w-10 lg:hidden"
        >
          <Menu className="h-4 w-4 sm:h-5 sm:w-5" />
        </button>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-medium text-[#756358] dark:text-[#9CA3AF] sm:text-xs">
            {activePage === 'overview' ? 'Good day, Admin' : 'Daily Word Control Centre'}
          </p>
          <h1 className="truncate font-display text-[15px] font-bold leading-snug tracking-tight text-[#542407] dark:text-[#F4F5F7] sm:text-xl lg:text-2xl">
            {PAGE_TITLES[activePage]}
          </h1>
        </div>
      </div>

      {/* Right Utility Cluster (Theme toggle, Avatar/Settings, Search) */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
        {/* Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E7DCD4] bg-white text-[#542407] transition-colors hover:bg-[#FAF5F1] dark:border-[#262932] dark:bg-[#16181D] dark:text-[#FB923C] dark:hover:bg-[#22252D] sm:h-10 sm:w-10"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
          ) : (
            <Moon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
          )}
        </button>

        {/* Admin Account Avatar Button */}
        <button
          type="button"
          onClick={() => onNavigate('admin-settings')}
          aria-label="Open administrator settings"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E7DCD4] bg-white text-left transition-colors hover:bg-[#FAF5F1] dark:border-[#262932] dark:bg-[#16181D] dark:hover:bg-[#22252D] sm:h-10 sm:w-auto sm:gap-2.5 sm:px-2.5 sm:pr-3"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#8B3A0E] text-[11px] font-semibold text-white dark:bg-[#EA6A2C] sm:h-7 sm:w-7 sm:text-xs">
            {initials || <User className="h-3.5 w-3.5" />}
          </span>
          <span className="hidden text-xs leading-tight sm:block">
            <span className="block font-semibold text-[#23150E] dark:text-[#F4F5F7]">
              {roleLabel}
            </span>
            <span className="block max-w-[110px] truncate text-[11px] text-[#756358] dark:text-[#9CA3AF]">
              {adminEmail || 'Settings'}
            </span>
          </span>
        </button>

        {/* Search Input with Live Section Quick-Jump */}
        <div className="relative hidden w-56 md:block lg:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
            placeholder="Search sections…"
            aria-label="Search admin sections"
            className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-white pl-10 pr-3 text-sm text-[#23150E] placeholder-[#9A897E] transition-colors focus:border-[#8B3A0E] focus:outline-none dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
          />

          {searchFocused && matches.length > 0 && (
            <div className="absolute right-0 top-12 z-30 w-full overflow-hidden rounded-xl border border-[#E7DCD4] bg-white py-1.5 shadow-lg dark:border-[#262932] dark:bg-[#16181D]">
              {matches.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onNavigate(item.id);
                    setSearchQuery('');
                    setSearchFocused(false);
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-2 text-left text-sm text-[#23150E] hover:bg-[#FAF5F1] dark:text-[#F4F5F7] dark:hover:bg-[#22252D]"
                >
                  <span className="truncate">{item.label}</span>
                  <span className="text-xs text-[#8B3A0E] dark:text-[#FB923C]">Open</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
