import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyRound, Pencil, RefreshCw, Save, Search, Trash2, X } from 'lucide-react';
import { adminFetch, sb } from '../../lib/supabase';
import { ensureProfilesWarm } from '../../lib/quizPerformanceCache';
import { formatShortDate } from '../../lib/readingPlan';
import { ConfirmModalState, MemberItem, MemberProfile, MemberUser } from '../../types/admin';

interface MembersPageProps {
  onNotice: (message: string, bad?: boolean) => void;
  onAskConfirm: (modal: ConfirmModalState) => void;
}

export const MembersPage: React.FC<MembersPageProps> = ({ onNotice, onAskConfirm }) => {
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');

  // Edit panel state
  const [editingMember, setEditingMember] = useState<MemberItem | null>(null);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await adminFetch<{ users?: MemberUser[] }>('list_users');
      const users = data.users || [];
      const { data: profiles, error } = await sb
        .from('profiles')
        .select('id,full_name,username,avatar_url,created_at');
      if (error) throw error;
      const map = new Map<string, MemberProfile>(
        ((profiles as MemberProfile[]) || []).map((p) => [p.id, p])
      );
      setMembers(
        users.map((u) => ({
          user: u,
          profile: map.get(u.id) || {},
        }))
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load members.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((x) =>
      [x.user.email, x.profile.full_name, x.profile.username]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [members, search]);

  const openEditor = (item: MemberItem) => {
    setEditingMember(item);
    setFullName(item.profile.full_name || '');
    setUsername(item.profile.username || '');
    setEmail(item.user.email || '');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setSaving(true);
    try {
      const id = editingMember.user.id;
      const profile = {
        id,
        full_name: fullName.trim(),
        username: username.trim().toLowerCase(),
        updated_at: new Date().toISOString(),
      };
      const { error } = await sb.from('profiles').upsert(profile, { onConflict: 'id' });
      if (error) throw error;

      const nextEmail = email.trim();
      const prevEmail = (editingMember.user.email || '').trim();
      const emailChanged =
        nextEmail.toLowerCase() !== prevEmail.toLowerCase();

      if (emailChanged) {
        await adminFetch('update_email', { user_id: id, email: nextEmail });
        onNotice(
          'Member profile and email updated. The member may need to confirm the email change depending on Auth settings.'
        );
      } else {
        onNotice('Member profile updated.');
      }

      await Promise.all([loadMembers(), ensureProfilesWarm(true)]);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Unable to update member.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleSendReset = () => {
    if (!editingMember) return;
    const targetId = editingMember.user.id;
    onAskConfirm({
      title: 'Send password reset?',
      message:
        'A password reset email will be sent to this member. Their existing password will not be shown.',
      acceptLabel: 'Send reset',
      onConfirm: async () => {
        await adminFetch('reset_password', { user_id: targetId });
        onNotice('Password reset email requested.');
      },
    });
  };

  const handleDeleteAccount = () => {
    if (!editingMember) return;
    const targetId = editingMember.user.id;
    onAskConfirm({
      title: 'Delete this member account?',
      message:
        'This permanently deletes the Auth account. Related rows may be removed by database cascade rules. This cannot be undone.',
      acceptLabel: 'Delete account',
      onConfirm: async () => {
        await adminFetch('delete_user', { user_id: targetId });
        setEditingMember(null);
        onNotice('Member account deleted.');
        await loadMembers();
      },
    });
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Search + Refresh Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="relative w-full min-w-0 sm:max-w-md sm:flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, username or email…"
            className="h-9 w-full rounded-xl border border-[#E7DCD4] bg-white pl-10 pr-3.5 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:h-10"
          />
        </div>

        <button
          type="button"
          onClick={loadMembers}
          disabled={loading}
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] transition-colors hover:bg-[#FAF6F3] disabled:opacity-50 dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:hover:bg-[#22252D] sm:h-10 sm:px-4"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Edit Member Panel (when active) */}
      {editingMember && (
        <section className="rounded-2xl border border-[#D8B49A] bg-white p-3.5 shadow-sm dark:border-[#EA6A2C]/40 dark:bg-[#16181D] sm:p-6">
          <div className="flex items-start justify-between gap-4 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
            <div>
              <h3 className="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7]">
                Edit member
              </h3>
              <p className="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF]">
                Profile details are stored in the member profile. ID:{' '}
                <span className="font-mono">{editingMember.user.id}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingMember(null)}
              aria-label="Close member editor"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[#756358] hover:bg-[#FAF6F3] dark:text-[#9CA3AF] dark:hover:bg-[#22252D]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                  Full name
                </span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                  Username
                </span>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
                  Email address
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? 'Saving…' : 'Save profile'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSendReset}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-4 text-xs font-semibold text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Send password reset</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleDeleteAccount}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete member account</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Member Accounts Table */}
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
              Member accounts
            </h2>
            <p className="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
              Review profiles and manage member access.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#756358] tabular-nums dark:text-[#9CA3AF]">
            {filtered.length} shown
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932]">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    Loading members…
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
                    {loadError}
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    No members found.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr
                    key={item.user.id}
                    className="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                        {item.profile.full_name || item.profile.username || 'Unnamed member'}
                      </p>
                      <p className="text-xs text-[#756358] dark:text-[#9CA3AF]">
                        @{item.profile.username || 'no-username'} ·{' '}
                        <span className="font-mono text-[11px]">{item.user.id}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[#23150E] dark:text-[#E2E4E9]">
                      {item.user.email || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                      {formatShortDate(item.user.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditor(item)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E7DCD4] bg-white px-3 text-xs font-semibold text-[#8B3A0E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] dark:hover:bg-[#282C36]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Review / edit</span>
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
