import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Eye, RotateCcw, Trash2 } from 'lucide-react';
import { sb } from '../../lib/supabase';
import {
  ensureMissingProfiles,
  ensureProfilesWarm,
  getCachedProfilesMap,
  invalidateDayAttempts,
  QUIZ_ATTEMPT_SUMMARY_COLUMNS,
} from '../../lib/quizPerformanceCache';
import { formatShortDate } from '../../lib/readingPlan';
import { ConfirmModalState, PrivateNoteRow, QuizAttemptRow } from '../../types/admin';
import { QuizAttemptDetailModal } from '../ui/QuizAttemptDetailModal';
import { QuizDeletePolicyModal } from '../ui/QuizDeletePolicyModal';

interface RecordsPageProps {
  onNotice: (message: string, bad?: boolean) => void;
  onAskConfirm: (modal: ConfirmModalState) => void;
  onOpenQuizPerformance?: () => void;
}

interface GroupedQuizRecord {
  key: string;
  userId: string;
  username: string;
  studyDate: string;
  chapterReference: string;
  attempts: QuizAttemptRow[];
  initialAttempt: QuizAttemptRow;
  retakeAttempts: QuizAttemptRow[];
  latestAttempt: QuizAttemptRow;
}

export const RecordsPage: React.FC<RecordsPageProps> = ({
  onNotice,
  onAskConfirm,
  onOpenQuizPerformance,
}) => {
  const [memberUuid, setMemberUuid] = useState('');
  const [notes, setNotes] = useState<PrivateNoteRow[]>([]);
  const [quizzes, setQuizzes] = useState<QuizAttemptRow[]>([]);
  const [userNames, setUserNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [reviewKey, setReviewKey] = useState<string | null>(null);
  const [showPolicyModal, setShowPolicyModal] = useState(false);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    const uid = memberUuid.trim();
    try {
      let nq = sb
        .from('notes')
        .select('id,user_id,study_date,chapter_reference,content,updated_at')
        .order('study_date', { ascending: false })
        .limit(300);
      let qq = sb
        .from('quiz_attempts')
        .select(QUIZ_ATTEMPT_SUMMARY_COLUMNS)
        .order('study_date', { ascending: false })
        .limit(400);

      if (uid) {
        nq = nq.eq('user_id', uid);
        qq = qq.eq('user_id', uid);
      }

      const [notesRes, quizRes] = await Promise.all([
        nq,
        qq,
        ensureProfilesWarm(false),
      ]);
      if (notesRes.error) throw new Error(`Notes: ${notesRes.error.message}`);
      if (quizRes.error) throw new Error(`Quiz attempts: ${quizRes.error.message}`);

      const noteRows = (notesRes.data as PrivateNoteRow[]) || [];
      const quizRows = (quizRes.data as QuizAttemptRow[]) || [];

      const allUserIds = [
        ...new Set(
          [...noteRows.map((x) => x.user_id), ...quizRows.map((x) => x.user_id)].filter(
            Boolean
          )
        ),
      ];
      await ensureMissingProfiles(allUserIds);

      const profileMap = getCachedProfilesMap();
      const nameMap: Record<string, string> = {};
      allUserIds.forEach((id) => {
        const p = profileMap.get(id);
        nameMap[id] = p?.username || p?.full_name || 'Member';
      });

      setUserNames(nameMap);
      setNotes(noteRows);
      setQuizzes(quizRows);
    } catch (err) {
      onNotice(
        `Records could not load: ${err instanceof Error ? err.message : 'Error'}`,
        true
      );
    } finally {
      setLoading(false);
    }
  }, [memberUuid, onNotice]);

  useEffect(() => {
    loadRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const groupedQuizzes = useMemo<GroupedQuizRecord[]>(() => {
    const map = new Map<string, QuizAttemptRow[]>();
    const chronological = [...quizzes].sort((a, b) => {
      if (a.created_at && b.created_at) {
        return String(a.created_at).localeCompare(String(b.created_at));
      }
      return 0;
    });

    for (const row of chronological) {
      const key = `${row.user_id}|${row.study_date}`;
      const list = map.get(key) || [];
      list.push(row);
      map.set(key, list);
    }

    return Array.from(map.entries())
      .map(([key, attempts]) => ({
        key,
        userId: attempts[0].user_id,
        username: userNames[attempts[0].user_id] || 'Member',
        studyDate: attempts[0].study_date,
        chapterReference: attempts[0].chapter_reference || '—',
        attempts,
        initialAttempt: attempts[0],
        retakeAttempts: attempts.slice(1),
        latestAttempt: attempts[attempts.length - 1],
      }))
      .sort((a, b) => b.studyDate.localeCompare(a.studyDate));
  }, [quizzes, userNames]);

  const activeReviewRecord = useMemo(
    () =>
      reviewKey
        ? groupedQuizzes.find((item) => item.key === reviewKey) || null
        : null,
    [groupedQuizzes, reviewKey]
  );

  const deleteAttemptIds = async (ids: string[]): Promise<boolean> => {
    const validIds = ids.filter(Boolean);
    if (!validIds.length) {
      throw new Error('No attempt ID found to delete.');
    }
    const { data, error } = await sb
      .from('quiz_attempts')
      .delete()
      .in('id', validIds)
      .select('id');
    if (error) {
      const msg = `${error.code || ''} ${error.message || ''}`;
      if (/42501|permission denied|row-level security/i.test(msg)) {
        setShowPolicyModal(true);
        return false;
      }
      throw error;
    }
    if (!data || data.length === 0) {
      setShowPolicyModal(true);
      return false;
    }
    return true;
  };

  const handleDeleteQuizRecord = (record: GroupedQuizRecord) => {
    const count = record.attempts.length;
    onAskConfirm({
      title: count === 1 ? 'Delete quiz attempt?' : 'Delete quiz attempts?',
      message: `This permanently removes ${
        count === 1 ? 'the quiz attempt' : `all ${count} quiz attempts`
      } for ${record.username} on ${record.studyDate}.`,
      acceptLabel: 'Delete',
      tone: 'danger',
      onConfirm: async () => {
        const deleted = await deleteAttemptIds(record.attempts.map((a) => a.id));
        if (!deleted) return;
        invalidateDayAttempts(record.studyDate);
        if (reviewKey === record.key) setReviewKey(null);
        onNotice(
          count === 1
            ? 'Quiz attempt deleted.'
            : `${count} quiz attempts deleted.`
        );
        await loadRecords();
      },
    });
  };

  const handleDeleteSingleAttempt = (
    record: GroupedQuizRecord,
    attempt: QuizAttemptRow,
    label: string
  ) => {
    onAskConfirm({
      title: `Delete ${label.toLowerCase()}?`,
      message: `This permanently removes ${label.toLowerCase()} (${attempt.score}%) for ${record.username} on ${record.studyDate}.`,
      acceptLabel: 'Delete',
      tone: 'danger',
      onConfirm: async () => {
        const deleted = await deleteAttemptIds([attempt.id]);
        if (!deleted) return;
        invalidateDayAttempts(record.studyDate);
        onNotice(`${label} deleted.`);
        await loadRecords();
      },
    });
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
        <input
          type="text"
          value={memberUuid}
          onChange={(e) => setMemberUuid(e.target.value)}
          placeholder="Member UUID (optional)"
          className="h-9 w-full min-w-0 rounded-xl border border-[#E7DCD4] bg-white px-3.5 font-mono text-xs text-[#23150E] placeholder-[#9A897E] focus:border-[#8B3A0E] focus:outline-none dark:border-[#262932] dark:bg-[#16181D] dark:text-[#F4F5F7] dark:placeholder-[#6B7280] dark:focus:border-[#FB923C] sm:h-10 sm:max-w-md sm:flex-1"
        />
        <button
          type="button"
          onClick={loadRecords}
          disabled={loading}
          className="inline-flex h-9 items-center rounded-xl bg-[#8B3A0E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40] sm:h-10"
        >
          {loading ? 'Loading…' : 'Load records'}
        </button>
      </div>

      {/* Private Bible Study Notes */}
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-3.5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#542407] dark:text-[#F4F5F7] sm:text-lg">
              Private Bible study notes
            </h2>
            <p className="mt-1 text-xs text-[#756358] dark:text-[#9CA3AF] sm:text-sm">
              Restricted administrator access. Notes remain private to members on the public website.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#756358] tabular-nums dark:text-[#9CA3AF]">
            {notes.length} records
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932]">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Study date</th>
                <th className="px-4 py-3">Chapter</th>
                <th className="px-4 py-3">Note</th>
                <th className="px-4 py-3">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    Loading…
                  </td>
                </tr>
              ) : notes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    No notes found.
                  </td>
                </tr>
              ) : (
                notes.map((n) => (
                  <tr
                    key={n.id}
                    className="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]"
                  >
                    <td className="px-4 py-3 font-semibold text-[#542407] dark:text-[#F4F5F7]">
                      {userNames[n.user_id] || 'Member'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#23150E] dark:text-[#E2E4E9]">
                      {n.study_date}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#542407] dark:text-[#F4F5F7]">
                      {n.chapter_reference || '—'}
                    </td>
                    <td className="max-w-md px-4 py-3 text-[#23150E] dark:text-[#E2E4E9]">
                      {n.content}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[#756358] dark:text-[#9CA3AF]">
                      {formatShortDate(n.updated_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Quiz Performance */}
      <section className="rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
              Quiz performance
            </h2>
            <p className="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
              Member usernames, scores, and retake scores across reading days.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-[#756358] tabular-nums dark:text-[#9CA3AF]">
              {groupedQuizzes.length} entries ({quizzes.length} attempts)
            </span>
            {onOpenQuizPerformance && (
              <button
                type="button"
                onClick={onOpenQuizPerformance}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 text-xs font-semibold text-[#8B3A0E] transition-colors hover:bg-[#F3ECE7] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#FB923C] dark:hover:bg-[#282C36]"
              >
                <span>Filter by day</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#EFE5DD] dark:border-[#262932]">
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE5DD] bg-[#FAF6F3] text-xs font-semibold text-[#756358] dark:border-[#262932] dark:bg-[#101115] dark:text-[#9CA3AF]">
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Study date</th>
                <th className="px-4 py-3">Chapter</th>
                <th className="px-4 py-3">Initial score</th>
                <th className="px-4 py-3">Retake scores</th>
                <th className="px-4 py-3">Result</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECE7] dark:divide-[#23262F]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    Loading…
                  </td>
                </tr>
              ) : groupedQuizzes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-[#756358] dark:text-[#9CA3AF]">
                    No quiz attempts found.
                  </td>
                </tr>
              ) : (
                groupedQuizzes.map((q) => (
                  <tr
                    key={q.key}
                    className="transition-colors hover:bg-[#FAF6F3]/70 dark:hover:bg-[#1B1E25]"
                  >
                    <td className="px-4 py-3 font-semibold text-[#542407] dark:text-[#F4F5F7]">
                      {q.username}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#23150E] dark:text-[#E2E4E9]">
                      {q.studyDate}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#542407] dark:text-[#F4F5F7]">
                      {q.chapterReference}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <span className="font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                        {q.initialAttempt.score}%
                      </span>{' '}
                      <span className="text-xs text-[#756358] dark:text-[#9CA3AF]">
                        ({q.initialAttempt.correct_answers}/
                        {q.initialAttempt.total_questions})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[#23150E] dark:text-[#E2E4E9]">
                      {q.retakeAttempts.length > 0 ? (
                        <div className="space-y-0.5">
                          {q.retakeAttempts.map((retake, rIdx) => (
                            <div key={retake.id || rIdx}>
                              <span className="text-[#756358] dark:text-[#9CA3AF]">
                                Retake {rIdx + 1}:
                              </span>{' '}
                              <span className="font-semibold text-[#23150E] dark:text-[#F4F5F7]">
                                {retake.score}%
                              </span>{' '}
                              <span className="text-[#756358] dark:text-[#9CA3AF]">
                                ({retake.correct_answers}/
                                {retake.total_questions})
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[#756358] dark:text-[#9CA3AF]">
                          —
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          q.latestAttempt.passed
                            ? 'text-[#15803D] dark:text-[#6EE7B7]'
                            : 'text-[#B45309] dark:text-[#FCD34D]'
                        }`}
                      >
                        {q.latestAttempt.passed ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>PASSED ({q.latestAttempt.score}%)</span>
                          </>
                        ) : (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>RETAKE ({q.latestAttempt.score}%)</span>
                          </>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewKey(q.key)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E7DCD4] bg-white px-2.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuizRecord(q)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5] dark:hover:bg-[#EF4444]/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <QuizAttemptDetailModal
        open={Boolean(activeReviewRecord)}
        username={activeReviewRecord?.username || ''}
        studyDate={activeReviewRecord?.studyDate || ''}
        chapterReference={activeReviewRecord?.chapterReference}
        attempts={activeReviewRecord?.attempts || []}
        onClose={() => setReviewKey(null)}
        onDeleteAttempt={
          activeReviewRecord
            ? (attempt, label) =>
                handleDeleteSingleAttempt(activeReviewRecord, attempt, label)
            : undefined
        }
      />

      <QuizDeletePolicyModal
        open={showPolicyModal}
        onClose={() => setShowPolicyModal(false)}
      />
    </div>
  );
};
