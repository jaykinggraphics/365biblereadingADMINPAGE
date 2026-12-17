import { useCallback, useEffect, useRef, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { sb } from './lib/supabase';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar';
import { invalidateQuizBankCache } from './lib/quizPerformanceCache';
import {
  AdminPageId,
  AdminRole,
  ConfirmModalState,
  DailyQuizRecord,
  DailyStudyRecord,
  OverviewStats,
  ThemeMode,
  ToastNotice,
} from './types/admin';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { ToastNoticeBar } from './components/ui/ToastNotice';
import { ConfirmModal } from './components/ui/ConfirmModal';
import { StudyPreviewModal } from './components/ui/StudyPreviewModal';
import { QuizPreviewModal } from './components/ui/QuizPreviewModal';
import { LoginView } from './components/pages/LoginView';
import { OverviewPage } from './components/pages/OverviewPage';
import { StudyEditorPage } from './components/pages/StudyEditorPage';
import { PreparedStudiesPage } from './components/pages/PreparedStudiesPage';
import { QuizBuilderPage } from './components/pages/QuizBuilderPage';
import { PreparedQuizzesPage } from './components/pages/PreparedQuizzesPage';
import { QuizPerformancePage } from './components/pages/QuizPerformancePage';
import { HomepageImagePage } from './components/pages/HomepageImagePage';
import { MembersPage } from './components/pages/MembersPage';
import { AttendancePage } from './components/pages/AttendancePage';
import { CommentsPage } from './components/pages/CommentsPage';
import { CommunityPage } from './components/pages/CommunityPage';
import { ActivityPage } from './components/pages/ActivityPage';
import { EngagementPage } from './components/pages/EngagementPage';
import { RecordsPage } from './components/pages/RecordsPage';
import { AdminSettingsPage } from './components/pages/AdminSettingsPage';

const ADMIN_THEME_KEY = 'dailyword_admin_theme_v1';
const ADMIN_IDLE_KEY = 'dailyword_last_activity_v1';
const ADMIN_IDLE_LIMIT = 3 * 60 * 60 * 1000;

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(ADMIN_THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [authChecking, setAuthChecking] = useState(true);
  const [currentAdmin, setCurrentAdmin] = useState<User | null>(null);
  const [currentRole, setCurrentRole] = useState<AdminRole>('admin');
  const [loginError, setLoginError] = useState('');

  const [activePage, setActivePage] = useState<AdminPageId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const [confirmModal, setConfirmModal] = useState<ConfirmModalState | null>(null);

  const [studyDate, setStudyDate] = useState('2027-01-01');
  const [studiesRefreshSignal, setStudiesRefreshSignal] = useState(0);
  const [studyPreview, setStudyPreview] = useState<{
    open: boolean;
    title: string;
    record: Partial<DailyStudyRecord> | null;
  }>({ open: false, title: '', record: null });

  const [quizDate, setQuizDate] = useState('2027-01-01');
  const [quizzesRefreshSignal, setQuizzesRefreshSignal] = useState(0);
  const [quizPreview, setQuizPreview] = useState<{
    open: boolean;
    title: string;
    record: Partial<DailyQuizRecord> | null;
  }>({ open: false, title: '', record: null });

  const [overviewStats, setOverviewStats] = useState<OverviewStats | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  // Keep Android system bars outside the web content and match the dashboard theme.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void StatusBar.setOverlaysWebView({ overlay: false });
    void StatusBar.setBackgroundColor({ color: theme === 'dark' ? '#0B0C0F' : '#F3ECE7' });
    void StatusBar.setStyle({ style: theme === 'dark' ? StatusBarStyle.Dark : StatusBarStyle.Light });
  }, [theme]);

  // Sync light/dark theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.dataset.adminTheme = theme;
    try {
      localStorage.setItem(ADMIN_THEME_KEY, theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  const showNotice = useCallback((message: string, bad = false) => {
    setNotice({ id: Date.now(), message, bad });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 4800);
  }, []);

  const verifyAdminRole = useCallback(async (user: User) => {
    const { data, error } = await sb
      .from('daily_word_admins')
      .select('role,active')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data || !data.active) {
      throw new Error('This account is not authorised to access administration.');
    }
    setCurrentAdmin(user);
    setCurrentRole(data.role === 'super_admin' ? 'super_admin' : 'admin');
    try {
      localStorage.setItem(ADMIN_IDLE_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const countTable = async (table: string) => {
        const { count, error } = await sb
          .from(table)
          .select('*', { count: 'exact', head: true });
        if (error) throw error;
        return count || 0;
      };

      const [members, likes, comments, reflections, studiesRes] = await Promise.all([
        countTable('profiles'),
        countTable('daily_verse_likes'),
        countTable('daily_verse_comments'),
        countTable('reflections'),
        sb
          .from('daily_studies')
          .select('study_date,published')
          .gte('study_date', '2027-01-01')
          .lte('study_date', '2027-12-31'),
      ]);

      if (studiesRes.error) throw studiesRes.error;
      const studyRows = studiesRes.data || [];
      const monthlyCounts = Array(12).fill(0);
      let publishedCount = 0;

      studyRows.forEach((row: { study_date: string; published: boolean }) => {
        const m = Number(String(row.study_date || '').slice(5, 7));
        if (m >= 1 && m <= 12) monthlyCounts[m - 1] += 1;
        if (row.published) publishedCount += 1;
      });

      setOverviewStats({
        members,
        likes,
        comments,
        reflections,
        studiesTotal: studyRows.length,
        studiesPublished: publishedCount,
        monthlyPreparedCounts: monthlyCounts,
      });
    } catch (err) {
      showNotice(
        `Some overview totals could not load: ${err instanceof Error ? err.message : 'Error'}`,
        true
      );
    } finally {
      setOverviewLoading(false);
    }
  }, [showNotice]);

  // Initial session check & auth listener
  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const {
          data: { session },
          error,
        } = await sb.auth.getSession();
        if (error) throw error;
        if (session?.user) {
          try {
            await verifyAdminRole(session.user);
          } catch (err) {
            await sb.auth.signOut({ scope: 'local' });
            if (mounted) {
              setLoginError(
                err instanceof Error ? err.message : 'Not authorised for admin.'
              );
            }
          }
        }
      } catch (err) {
        if (mounted) {
          setLoginError('Unable to verify your session. Please sign in again.');
        }
      } finally {
        if (mounted) setAuthChecking(false);
      }
    })();

    const { data: authListener } = sb.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_OUT') {
          setCurrentAdmin(null);
          setOverviewStats(null);
        } else if (event === 'SIGNED_IN' && session?.user && !currentAdmin) {
          try {
            await verifyAdminRole(session.user);
          } catch (err) {
            setLoginError(err instanceof Error ? err.message : 'Sign-in rejected.');
            await sb.auth.signOut();
          }
        }
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verifyAdminRole]);

  // Load overview whenever signed in and switching to overview
  useEffect(() => {
    if (currentAdmin && activePage === 'overview') {
      loadOverview();
    }
  }, [currentAdmin, activePage, loadOverview]);

  // 3-hour admin inactivity auto-signout
  useEffect(() => {
    if (!currentAdmin) return;
    let idleTimer: number | undefined;

    const scheduleTimer = () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(async () => {
        const last = Number(localStorage.getItem(ADMIN_IDLE_KEY) || 0);
        if (Date.now() - last < ADMIN_IDLE_LIMIT) {
          scheduleTimer();
          return;
        }
        await sb.auth.signOut({ scope: 'local' });
        setCurrentAdmin(null);
        setLoginError(
          'You were signed out after three hours of inactivity. Please sign in again.'
        );
      }, ADMIN_IDLE_LIMIT);
    };

    const markActivity = () => {
      try {
        localStorage.setItem(ADMIN_IDLE_KEY, String(Date.now()));
      } catch {
        // ignore
      }
      scheduleTimer();
    };

    const events = [
      'pointerdown',
      'pointermove',
      'keydown',
      'scroll',
      'touchstart',
      'click',
      'input',
      'change',
    ];
    events.forEach((evt) =>
      document.addEventListener(evt, markActivity, { passive: true })
    );
    scheduleTimer();

    return () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      events.forEach((evt) => document.removeEventListener(evt, markActivity));
    };
  }, [currentAdmin]);

  const handleSignIn = async (email: string, password: string) => {
    setLoginError('');
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error('Sign in did not return an account.');
    try {
      await verifyAdminRole(data.user);
      setActivePage('overview');
    } catch (err) {
      await sb.auth.signOut();
      throw err;
    }
  };

  const handleSignOut = async () => {
    await sb.auth.signOut();
    setCurrentAdmin(null);
    setActivePage('overview');
  };

  const handleNavigate = (page: AdminPageId) => {
    setActivePage(page);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3ECE7] px-4 dark:bg-[#0B0C0F]">
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-[#E7DCD4] bg-white px-8 py-8 text-center shadow-sm dark:border-[#262932] dark:bg-[#16181D]">
          <img
            src="/assets/logo2.png"
            alt="Daily Word"
            className="block h-10 w-auto dark:hidden"
          />
          <img
            src="/assets/logo1.png"
            alt="Daily Word"
            className="hidden h-10 w-auto dark:block"
          />
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#E7DCD4] border-t-[#8B3A0E] dark:border-[#2F333E] dark:border-t-[#FB923C]" />
          <p className="text-sm font-medium text-[#756358] dark:text-[#9CA3AF]">
            Loading Daily Word administration…
          </p>
        </div>
      </div>
    );
  }

  if (!currentAdmin) {
    return (
      <LoginView
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onSignIn={handleSignIn}
        externalError={loginError}
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F3ECE7] text-[#23150E] transition-colors dark:bg-[#0B0C0F] dark:text-[#F4F5F7]">
      <Sidebar
        activePage={activePage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={handleNavigate}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <main className="mx-auto w-full max-w-[1320px] flex-1 px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8">
          <TopBar
            activePage={activePage}
            theme={theme}
            adminEmail={currentAdmin.email || ''}
            adminRole={currentRole}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onNavigate={handleNavigate}
          />

          <ToastNoticeBar notice={notice} onDismiss={() => setNotice(null)} />

          {activePage === 'overview' && (
            <OverviewPage
              stats={overviewStats}
              loading={overviewLoading}
              onRefresh={loadOverview}
              onNavigate={handleNavigate}
            />
          )}

          {activePage === 'studies' && (
            <StudyEditorPage
              selectedDate={studyDate}
              onSelectDate={setStudyDate}
              adminUserId={currentAdmin.id}
              onNotice={showNotice}
              onAskConfirm={setConfirmModal}
              onOpenPreview={(record, title) =>
                setStudyPreview({ open: true, record, title })
              }
              onStudiesChanged={() => setStudiesRefreshSignal((n) => n + 1)}
            />
          )}

          {activePage === 'prepared-studies' && (
            <PreparedStudiesPage
              refreshSignal={studiesRefreshSignal}
              onNotice={showNotice}
              onAskConfirm={setConfirmModal}
              onEditStudy={(date) => {
                setStudyDate(date);
                handleNavigate('studies');
              }}
              onOpenPreview={(record, title) =>
                setStudyPreview({ open: true, record, title })
              }
            />
          )}

          {activePage === 'quizzes' && (
            <QuizBuilderPage
              selectedDate={quizDate}
              onSelectDate={setQuizDate}
              adminUserId={currentAdmin.id}
              onNotice={showNotice}
              onAskConfirm={setConfirmModal}
              onOpenPreview={(record, title) =>
                setQuizPreview({ open: true, record, title })
              }
              onQuizzesChanged={() => {
                invalidateQuizBankCache();
                setQuizzesRefreshSignal((n) => n + 1);
              }}
            />
          )}

          {activePage === 'prepared-quizzes' && (
            <PreparedQuizzesPage
              refreshSignal={quizzesRefreshSignal}
              onNotice={showNotice}
              onAskConfirm={setConfirmModal}
              onEditQuiz={(date) => {
                setQuizDate(date);
                handleNavigate('quizzes');
              }}
              onOpenPreview={(record, title) =>
                setQuizPreview({ open: true, record, title })
              }
              onQuizzesChanged={() => {
                invalidateQuizBankCache();
                setQuizzesRefreshSignal((n) => n + 1);
              }}
            />
          )}

          {activePage === 'quiz-performance' && (
            <QuizPerformancePage
              selectedDate={quizDate}
              onSelectDate={setQuizDate}
              onNotice={showNotice}
              onAskConfirm={setConfirmModal}
            />
          )}

          {activePage === 'homepage' && (
            <HomepageImagePage
              adminUserId={currentAdmin.id}
              onNotice={showNotice}
            />
          )}

          {activePage === 'members' && (
            <MembersPage
              onNotice={showNotice}
              onAskConfirm={setConfirmModal}
            />
          )}

          {activePage === 'attendance' && (
            <AttendancePage
              onNotice={showNotice}
              onAskConfirm={setConfirmModal}
            />
          )}

          {activePage === 'comments' && (
            <CommentsPage
              onNotice={showNotice}
              onAskConfirm={setConfirmModal}
            />
          )}

          {activePage === 'community' && (
            <CommunityPage onNotice={showNotice} />
          )}

          {activePage === 'activity' && (
            <ActivityPage onNotice={showNotice} />
          )}

          {activePage === 'engagement' && (
            <EngagementPage onNotice={showNotice} />
          )}

          {activePage === 'records' && (
            <RecordsPage
              onNotice={showNotice}
              onAskConfirm={setConfirmModal}
              onOpenQuizPerformance={() => handleNavigate('quiz-performance')}
            />
          )}

          {activePage === 'admin-settings' && (
            <AdminSettingsPage
              adminEmail={currentAdmin.email || ''}
              adminRole={currentRole}
              theme={theme}
              onSetTheme={setTheme}
              onSignOut={handleSignOut}
            />
          )}
        </main>
      </div>

      <StudyPreviewModal
        open={studyPreview.open}
        title={studyPreview.title}
        record={studyPreview.record}
        onClose={() => setStudyPreview((prev) => ({ ...prev, open: false }))}
      />

      <QuizPreviewModal
        open={quizPreview.open}
        title={quizPreview.title}
        record={quizPreview.record}
        onClose={() => setQuizPreview((prev) => ({ ...prev, open: false }))}
      />

      <ConfirmModal
        modal={confirmModal}
        onClose={(closed) =>
          setConfirmModal((curr) => (!closed || curr === closed ? null : curr))
        }
        onError={(msg) => showNotice(msg, true)}
      />
    </div>
  );
}
