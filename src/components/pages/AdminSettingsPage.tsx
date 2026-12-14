import React from 'react';
import { LogOut, Moon, ShieldCheck, Sun } from 'lucide-react';
import { AdminRole, ThemeMode } from '../../types/admin';

interface AdminSettingsPageProps {
  adminEmail: string;
  adminRole: AdminRole;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  onSignOut: () => Promise<void>;
}

export const AdminSettingsPage: React.FC<AdminSettingsPageProps> = ({
  adminEmail,
  adminRole,
  theme,
  onSetTheme,
  onSignOut,
}) => {
  const roleLabel = adminRole === 'super_admin' ? 'Super Admin' : 'Admin';

  return (
    <div className="max-w-2xl space-y-5">
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-6 dark:border-[#262932] dark:bg-[#16181D]">
        <div className="flex items-start gap-3 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF0E7] text-[#E86324] dark:bg-[#EA6A2C]/15 dark:text-[#FB923C]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
              Administrator account
            </h2>
            <p className="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
              View the account currently signed in to Daily Word administration.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-[#FAF6F3] p-4 dark:bg-[#101115]">
            <p className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
              Account email
            </p>
            <p className="mt-1 break-all font-display text-sm font-bold text-[#23150E] dark:text-[#F4F5F7]">
              {adminEmail || '—'}
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF6F3] p-4 dark:bg-[#101115]">
            <p className="text-xs font-medium text-[#756358] dark:text-[#9CA3AF]">
              Administrator role
            </p>
            <p className="mt-1 font-display text-sm font-bold text-[#8B3A0E] dark:text-[#FB923C]">
              {roleLabel}
            </p>
          </div>
        </div>

        <div className="mt-5 border-t border-[#F1E7DF] pt-5 dark:border-[#23262F]">
          <p className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
            Appearance
          </p>
          <p className="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF]">
            Choose light or dark mode for the administration workspace.
          </p>
          <div className="mt-3 inline-flex rounded-xl bg-[#FAF6F3] p-1 dark:bg-[#101115]">
            <button
              type="button"
              onClick={() => onSetTheme('light')}
              className={`inline-flex h-9 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
                theme === 'light'
                  ? 'bg-white text-[#542407] shadow-xs dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                  : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>Light mode</span>
            </button>
            <button
              type="button"
              onClick={() => onSetTheme('dark')}
              className={`inline-flex h-9 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
                theme === 'dark'
                  ? 'bg-white text-[#542407] shadow-xs dark:bg-[#1F2229] dark:text-[#F4F5F7]'
                  : 'text-[#756358] hover:text-[#23150E] dark:text-[#9CA3AF]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>Dark mode</span>
            </button>
          </div>
        </div>

        <div className="mt-6 flex justify-end border-t border-[#F1E7DF] pt-5 dark:border-[#23262F]">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#B91C1C] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C]"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </button>
        </div>
      </section>
    </div>
  );
};
