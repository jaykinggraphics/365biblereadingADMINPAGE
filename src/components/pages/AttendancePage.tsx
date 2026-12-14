import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarCheck, CheckSquare, RefreshCw, Search, Trash2 } from 'lucide-react';
import { adminFetch, sb } from '../../lib/supabase';
import { adminLagosToday, formatShortDate } from '../../lib/readingPlan';
import { AttendanceRecord, ConfirmModalState, MemberUser } from '../../types/admin';

interface AttendancePageProps {
  onNotice: (message: string, bad?: boolean) => void;
  onAskConfirm: (modal: ConfirmModalState) => void;
}

interface ProfileNameMapItem {
  id: string;
  full_name?: string;
  username?: string;
  email?: string;
}

export const AttendancePage: React.FC<AttendancePageProps> = ({
  onNotice,
  onAskConfirm,
}) => {
  const [dateFilter, setDateFilter] = useState(() => adminLagosToday());
  const [recordSearch, setRecordSearch] = useState('');
  const [memberSearch, setMemberSearch] = useState('');

  // Mark attendance member list
  const [memberRows, setMemberRows] = useState<MemberUser[]>([]);
  const [memberProfiles, setMemberProfiles] = useState<Map<string, ProfileNameMapItem>>(
    () => new Map()
  );
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(() => new Set());
  const [loadingMembers, setLoadingMembers] = useState(false);

  // Existing attendance records
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRecord[]>([]);
  const [attendanceProfiles, setAttendanceProfiles] = useState<
    Map<string, ProfileNameMapItem>
  >(() => new Map());
  const [selectedRecordIds, setSelectedRecordIds] = useState<Set<string>>(
    () => new Set()
  );
  const [loadingRecords, setLoadingRecords] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoadingMembers(true);
    try {
      const data = await adminFetch<{ users?: MemberUser[] }>(
        'list_attendance_members'
      );
      const users = data.users || [];
      const ids = users.map((u) => u.id).filter(Boolean);
      const { data: profiles, error } = ids.length
        ? await sb.from('profiles').select('id,full_name,username').in('id', ids)
        : { data: [], error: null };
      if (error) throw error;
      const map = new Map<string, ProfileNameMapItem>(
        (profiles || []).map((p: any) => [p.id, p])
      );
      const validIds = new Set(ids);
      setMemberRows(users);
      setMemberProfiles(map);
      setSelectedUserIds((prev) => new Set([...prev].filter((id) => validIds.has(id))));
    } catch (err) {
      onNotice(
        `Member list could not be loaded: ${err instanceof Error ? err.message : 'Error'}`,
        true
      );
    } finally {
      setLoadingMembers(false);
    }
  }, [onNotice]);

  const loadRecords = useCallback(
    async (overrideDate?: string) => {
      const activeDate = overrideDate !== undefined ? overrideDate : dateFilter;
      setLoadingRecords(true);
      try {
        const data = await adminFetch<{
          records?: AttendanceRecord[];
          truncated?: boolean;
        }>('list_attendance', { study_date: activeDate || null });

        const records = data.records || [];
        const ids = [...new Set(records.map((r) => r.user_id).filter(Boolean))];
        const [profilesRes, usersRes] = await Promise.all([
          ids.length
            ? sb.from('profiles').select('id,full_name,username').in('id', ids)
            : Promise.resolve({ data: [], error: null }),
          adminFetch<{ users?: MemberUser[] }>('list_users'),
        ]);
        if (profilesRes.error) throw profilesRes.error;

        const emails = new Map(
          (usersRes.users || []).map((u) => [u.id, u.email || ''])
        );
        const profileMap = new Map<string, ProfileNameMapItem>(
          ((profilesRes.data as any[]) || []).map((p) => [
            p.id,
            { ...p, email: emails.get(p.id) || '' },
          ])
        );
        records.forEach((r) => {
          if (!profileMap.has(r.user_id)) {
            profileMap.set(r.user_id, {
              id: r.user_id,
              email: emails.get(r.user_id) || '',
            });
          }
        });

        const validIds = new Set(records.map((r) => r.id));
        setAttendanceRows(records);
        setAttendanceProfiles(profileMap);
        setSelectedRecordIds(
          (prev) => new Set([...prev].filter((id) => validIds.has(id)))
        );

        if (data.truncated) {
          onNotice(
            'Showing the most recent 20,000 records. Use the date filter to narrow the list.',
            true
          );
        }
      } catch (err) {
        onNotice(
          `Attendance records could not be loaded: ${err instanceof Error ? err.message : 'Error'}`,
          true
        );
      } finally {
        setLoadingRecords(false);
      }
    },
    [dateFilter, onNotice]
  );

  useEffect(() => {
    loadMembers();
    loadRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return memberRows.filter((u) => {
      const p = memberProfiles.get(u.id) || { id: u.id };
      return [p.full_name, p.username, u.email, u.id]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [memberRows, memberProfiles, memberSearch]);

  const filteredRecords = useMemo(() => {
    const q = recordSearch.trim().toLowerCase();
    return attendanceRows.filter((r) => {
      const p = attendanceProfiles.get(r.user_id) || { id: r.user_id };
      return [p.full_name, p.username, p.email, r.user_id]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [attendanceRows, attendanceProfiles, recordSearch]);

  const allMembersChecked =
    filteredMembers.length > 0 &&
    filteredMembers.every((u) => selectedUserIds.has(u.id));

  const allRecordsChecked =
    filteredRecords.length > 0 &&
    filteredRecords.every((r) => selectedRecordIds.has(r.id));

  const requireDate = () => {
    if (!dateFilter) throw new Error('Choose an attendance date first.');
    return dateFilter;
  };

  const handleMarkAttendance = (userIds: string[], allMembers = false) => {
    let studyDate = '';
    try {
      studyDate = requireDate();
      if (
        studyDate < '2027-01-01' ||
        studyDate > '2027-12-31' ||
        studyDate > adminLagosToday()
      ) {
        throw new Error(
          'Attendance can only be marked for an unlocked 2027 reading day, from January 1, 2027 through today (Africa/Lagos time).'
        );
      }
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Invalid date.', true);
      return;
    }

    const targetText = allMembers
      ? 'all registered members'
      : `${userIds.length} selected member(s)`;

    onAskConfirm({
      title: 'Mark attendance?',
      message: `Mark attendance for ${targetText} on ${studyDate}? Existing attendance records will be kept and will not be duplicated.`,
      acceptLabel: 'Mark attendance',
      onConfirm: async () => {
        const result = await adminFetch<{
          marked?: number;
          already_marked?: number;
        }>('mark_attendance', {
          study_date: studyDate,
          user_ids: allMembers ? [] : userIds,
          all_members: allMembers,
        });
        onNotice(
          `${result.marked || 0} attendance record(s) marked. ${
            result.already_marked || 0
          } member(s) already had attendance for this date.`
        );
        setSelectedUserIds(new Set());
        await loadRecords();
      },
    });
  };

  const handleDeleteSelected = () => {
    const ids = [...selectedRecordIds];
    if (!ids.length) return;
    onAskConfirm({
      title: 'Delete selected attendance?',
      message: `You are about to permanently delete ${ids.length} attendance record(s). This cannot be undone.`,
      acceptLabel: 'Delete selected',
      onConfirm: async () => {
        let deleted = 0;
        for (let i = 0; i < ids.length; i += 1000) {
          const result = await adminFetch<{ deleted?: number }>(
            'delete_attendance',
            { record_ids: ids.slice(i, i + 1000) }
          );
          deleted += result.deleted || 0;
        }
        setSelectedRecordIds(new Set());
        onNotice(`${deleted} attendance record(s) deleted.`);
        await loadRecords();
      },
    });
  };

  const handleDeleteAllForDate = () => {
    let studyDate = '';
    try {
      studyDate = requireDate();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Choose a date.', true);
      return;
    }
    onAskConfirm({
      title: 'Delete all attendance for this date?',
      message: `Permanently delete every member attendance record for ${studyDate}? This affects each affected member's streak and history. This cannot be undone.`,
      acceptLabel: 'Delete all for date',
      onConfirm: async () => {
        const result = await adminFetch<{ deleted?: number }>(
          'delete_attendance_by_date',
          { study_date: studyDate }
        );
        setSelectedRecordIds(new Set());
        onNotice(
          `${result.deleted || 0} attendance record(s) deleted for ${studyDate}.`
        );
        await loadRecords();
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Global Attendance Filters */}
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
          <div>
            <h2 className="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
              Manage attendance records
            </h2>
            <p className="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
              Find attendance by member or date. Select individual records or select all records currently shown.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#756358] tabular-nums dark:text-[#9CA3AF]">
            {filteredRecords.length} shown
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1.5 lg:col-span-2">
            <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
              Search member
            </span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]" />
              <input
                type="search"
                value={recordSearch}
                onChange={(e) => setRecordSearch(e.target.value)}
                placeholder="Name, username or member ID"
                className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-9 pr-3 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C]"
              />
            </div>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
              Attendance date
            </span>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-sm text-[#23150E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:focus:border-[#FB923C]"
            />
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadRecords()}
              disabled={loadingRecords}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
            >
              Load records
            </button>
            <button
              type="button"
              onClick={() => {
                setRecordSearch('');
                setDateFilter('');
                loadRecords('');
              }}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#23150E] hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
            >
              Clear
            </button>
          </div>
        </div>
      </section>

      {/* Mark Attendance Subpanel */}
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#F1E7DF] pb-4 dark:border-[#23262F] sm:gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7]">
              Mark attendance for members
            </h3>
            <p className="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
              Choose one or more members, or mark all registered members for the selected date.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#756358] tabular-nums dark:text-[#9CA3AF]">
            {filteredMembers.length} shown
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="relative w-full min-w-0 sm:max-w-sm sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A897E]" />
            <input
              type="search"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Find a member (name, username, email)"
              className="h-9 w-full rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] pl-9 pr-3 text-sm text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:h-10"
            />
          </div>

          <button
            type="button"
            onClick={loadMembers}
            disabled={loadingMembers}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3.5 text-xs font-semibold text-[#23150E] hover:bg-[#F3ECE7] disabled:opacity-50 dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36] sm:h-10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingMembers ? 'animate-spin' : ''}`} />
            <span>Load members</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] px-4 py-3 dark:border-[#262932] dark:bg-[#101115]">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
              <input
                type="checkbox"
                checked={allMembersChecked}
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedUserIds(
                      (prev) => new Set([...prev, ...filteredMembers.map((m) => m.id)])
                    );
                  } else {
                    const drop = new Set(filteredMembers.map((m) => m.id));
                    setSelectedUserIds(
                      (prev) => new Set([...prev].filter((id) => !drop.has(id)))
                    );
                  }
                }}
                className="h-4 w-4 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]"
              />
              <span>Select all members shown</span>
            </label>
            <span className="text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
              {selectedUserIds.size} selected
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={selectedUserIds.size === 0}
              onClick={() => handleMarkAttendance([...selectedUserIds], false)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#8B3A0E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-45 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span>Mark selected</span>
            </button>
            <button
              type="button"
              onClick={() => handleMarkAttendance([], true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#8B3A0E] bg-white px-3.5 text-xs font-semibold text-[#8B3A0E] transition-colors hover:bg-[#FAF3EE] dark:border-[#EA6A2C] dark:bg-[#1F2229] dark:text-[#FB923C] dark:hover:bg-[#282C36]"
            >
              <CalendarCheck className="h-3.5 w-3.5" />
              <span>Mark all members</span>
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932]">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                <th className="w-12 px-4 py-3">Select</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Email</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
              {loadingMembers ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    Loading members…
                  </td>
                </tr>
              ) : filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    No members match this search.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((u) => {
                  const p = memberProfiles.get(u.id);
                  const checked = selectedUserIds.has(u.id);
                  return (
                    <tr
                      key={u.id}
                      className="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]"
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          aria-label={`Select ${p?.full_name || u.email || 'member'}`}
                          onChange={(e) => {
                            setSelectedUserIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(u.id);
                              else next.delete(u.id);
                              return next;
                            });
                          }}
                          className="h-4 w-4 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          {p?.full_name || p?.username || u.email || 'Member'}
                        </p>
                        <p className="text-xs text-[#756358] dark:text-[#9CA3AF]">
                          @{p?.username || 'member'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[#756358] dark:text-[#9CA3AF]">
                        {u.email || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Existing Attendance Records Subpanel */}
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
        <div className="border-b border-[#F1E7DF] pb-4 dark:border-[#23262F]">
          <h3 className="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7]">
            Existing attendance records
          </h3>
          <p className="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
            Delete individual records, selected records, or every attendance record for the chosen date.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] px-4 py-3 dark:border-[#262932] dark:bg-[#101115]">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]">
              <input
                type="checkbox"
                checked={allRecordsChecked}
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedRecordIds(
                      (prev) => new Set([...prev, ...filteredRecords.map((r) => r.id)])
                    );
                  } else {
                    const drop = new Set(filteredRecords.map((r) => r.id));
                    setSelectedRecordIds(
                      (prev) => new Set([...prev].filter((id) => !drop.has(id)))
                    );
                  }
                }}
                className="h-4 w-4 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]"
              />
              <span>Select all shown</span>
            </label>
            <span className="text-xs font-medium text-[#756358] tabular-nums dark:text-[#9CA3AF]">
              {selectedRecordIds.size} selected
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={selectedRecordIds.size === 0}
              onClick={handleDeleteSelected}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] disabled:opacity-45 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete selected</span>
            </button>
            <button
              type="button"
              onClick={handleDeleteAllForDate}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#B91C1C] px-3.5 text-xs font-semibold text-white hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete all for this date</span>
            </button>
          </div>
        </div>

        <p className="mt-3 text-xs text-[#B45309] dark:text-[#FCD34D]">
          Deleting attendance is permanent. It changes affected members&apos; streaks and attendance history, but does not delete their accounts.
        </p>

        <div className="mt-4 overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932]">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                <th className="w-12 px-4 py-3">Select</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Attendance date</th>
                <th className="px-4 py-3">Chapter</th>
                <th className="px-4 py-3">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
              {loadingRecords ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    Loading attendance records…
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    No attendance records match these filters.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => {
                  const p = attendanceProfiles.get(r.user_id);
                  const checked = selectedRecordIds.has(r.id);
                  return (
                    <tr
                      key={r.id}
                      className="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]"
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          aria-label={`Select attendance record for ${r.study_date}`}
                          onChange={(e) => {
                            setSelectedRecordIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(r.id);
                              else next.delete(r.id);
                              return next;
                            });
                          }}
                          className="h-4 w-4 rounded accent-[#8B3A0E] dark:accent-[#EA6A2C]"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                          {p?.full_name || p?.username || p?.email || 'Member'}
                        </p>
                        <p className="text-xs text-[#756358] dark:text-[#9CA3AF]">
                          {p?.email || p?.username || r.user_id}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#23150E] dark:text-[#E2E4E9]">
                        {r.study_date}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#542407] dark:text-[#F4F5F7]">
                        {r.chapter_reference || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                        {formatShortDate(r.created_at)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
