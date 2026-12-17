import React from 'react';
import { BookOpen, LayoutDashboard, Menu, Users } from 'lucide-react';
import { AdminPageId } from '../../types/admin';

interface MobileAdminNavProps {
  activePage: AdminPageId;
  onNavigate: (page: AdminPageId) => void;
  onOpenMenu: () => void;
}

export const MobileAdminNav: React.FC<MobileAdminNavProps> = ({
  activePage,
  onNavigate,
  onOpenMenu,
}) => {
  const studyActive = activePage === 'studies' || activePage === 'prepared-studies';
  const items = [
    { id: 'overview' as const, label: 'Home', icon: LayoutDashboard, active: activePage === 'overview' },
    { id: 'studies' as const, label: 'Studies', icon: BookOpen, active: studyActive },
    { id: 'members' as const, label: 'Members', icon: Users, active: activePage === 'members' },
  ];

  return (
    <nav
      aria-label="Quick admin navigation"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[#E7DCD4] bg-white/95 px-2 pt-2 backdrop-blur-lg dark:border-[#262932] dark:bg-[#111317]/95 md:hidden"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 8px)' }}
    >
      {items.map(({ id, label, icon: Icon, active }) => (
        <button
          key={id}
          type="button"
          onClick={() => onNavigate(id)}
          aria-current={active ? 'page' : undefined}
          className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition-colors ${
            active
              ? 'text-[#8B3A0E] dark:text-[#FB923C]'
              : 'text-[#88766B] hover:text-[#542407] dark:text-[#9CA3AF] dark:hover:text-white'
          }`}
        >
          <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : ''}`} />
          <span>{label}</span>
        </button>
      ))}
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open all admin sections"
        className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold text-[#88766B] transition-colors hover:text-[#542407] dark:text-[#9CA3AF] dark:hover:text-white"
      >
        <Menu className="h-5 w-5" />
        <span>More</span>
      </button>
    </nav>
  );
};
