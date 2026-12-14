export type AdminPageId =
  | 'overview'
  | 'studies'
  | 'prepared-studies'
  | 'quizzes'
  | 'prepared-quizzes'
  | 'quiz-performance'
  | 'homepage'
  | 'members'
  | 'attendance'
  | 'comments'
  | 'community'
  | 'activity'
  | 'engagement'
  | 'records'
  | 'admin-settings';

export type AdminRole = 'super_admin' | 'admin';

export type ThemeMode = 'light' | 'dark';

export interface ToastNotice {
  id: number;
  message: string;
  bad: boolean;
}

export interface ConfirmModalState {
  title: string;
  message: string;
  cancelLabel?: string;
  acceptLabel?: string;
  hideCancel?: boolean;
  tone?: 'danger' | 'primary' | 'success';
  onConfirm: () => Promise<void> | void;
}

export interface OverviewStats {
  members: number;
  likes: number;
  comments: number;
  reflections: number;
  studiesTotal: number;
  studiesPublished: number;
  monthlyPreparedCounts: number[];
}

export interface MemberUser {
  id: string;
  email?: string;
  created_at?: string;
}

export interface MemberProfile {
  id: string;
  full_name?: string;
  username?: string;
  avatar_url?: string;
  created_at?: string;
}

export interface MemberItem {
  user: MemberUser;
  profile: Partial<MemberProfile>;
}

export interface AttendanceRecord {
  id: string;
  user_id: string;
  study_date: string;
  chapter_reference?: string;
  created_at?: string;
}

export interface DailyStudyRecord {
  study_date: string;
  chapter_reference: string;
  introduction?: string;
  background?: string;
  key_verse_reference?: string;
  key_verse_text?: string;
  key_verse_version?: string;
  study_reflection?: string;
  reflection_questions?: string[];
  application?: string;
  prayer_point?: string;
  published: boolean;
  auto_generated?: boolean;
  updated_by?: string | null;
  updated_at?: string;
}

export interface QuizQuestion {
  question: string;
  options: [string, string, string, string] | string[];
  correct: number;
  explanation?: string;
  reference: string;
}

export interface DailyQuizRecord {
  quiz_date: string;
  chapter_reference: string;
  questions: QuizQuestion[];
  published: boolean;
  auto_generated?: boolean;
  updated_by?: string | null;
  updated_at?: string;
}

export interface VerseCommentRow {
  id: string;
  user_id: string;
  content: string;
  verse_date?: string;
  verse_reference?: string;
  created_at?: string;
  authorName: string;
  likesCount: number;
}

export interface CommunityReflectionRow {
  id: string;
  user_id: string;
  content: string;
  chapter_reference?: string;
  is_public: boolean;
  created_at?: string;
  authorName: string;
  likesCount: number;
}

export interface EngagementActivityRow {
  id: string;
  user_id?: string;
  verse_date?: string;
  verse_reference?: string;
  created_at?: string;
  kind: string;
  memberName: string;
}

export interface PrivateNoteRow {
  id: string;
  user_id: string;
  study_date: string;
  chapter_reference?: string;
  content: string;
  updated_at?: string;
}

export interface QuizAttemptRow {
  id: string;
  user_id: string;
  study_date: string;
  chapter_reference?: string;
  total_questions: number;
  correct_answers: number;
  score: number;
  passed: boolean;
  created_at?: string;
  answers?: unknown;
  selected_answers?: unknown;
  user_answers?: unknown;
  responses?: unknown;
  question_results?: unknown;
  details?: unknown;
}
