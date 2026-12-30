export type Role = 'student' | 'editor' | 'admin' | 'super_admin';
export type ReleaseMode = 'locked' | 'unlocked' | 'scheduled';
export type LessonType = 'online' | 'in_person';
export type StudyModality = 'presencial' | 'online' | 'hibrido';
export type CourseEnrollmentStatus = 'open' | 'soon' | 'closed';
export type EnrollmentStatus = 'pending' | 'approved' | 'rejected';

export const COURSE_ENROLLMENT_STATUS_OPTIONS: { value: CourseEnrollmentStatus; label: string }[] = [
  { value: 'open', label: 'Inscrições Abertas' },
  { value: 'soon', label: 'Inscrições em Breve' },
  { value: 'closed', label: 'Inscrições Encerradas' },
];

export const STUDY_MODALITY_OPTIONS: { value: StudyModality; label: string }[] = [
  { value: 'presencial', label: 'Presencial' },
  { value: 'online', label: 'Online' },
  { value: 'hibrido', label: 'Híbrido' },
];
export type EducationLevel = 'nenhum' | 'fundamental' | 'medio' | 'superior';
export type ComputerKnowledgeLevel = 'nenhum' | 'basico' | 'intermediario' | 'avancado';

export const EDUCATION_LEVEL_OPTIONS: { value: EducationLevel; label: string }[] = [
  { value: 'nenhum', label: 'Nenhum' },
  { value: 'fundamental', label: 'Fundamental' },
  { value: 'medio', label: 'Médio' },
  { value: 'superior', label: 'Superior' },
];

export const COMPUTER_KNOWLEDGE_OPTIONS: { value: ComputerKnowledgeLevel; label: string }[] = [
  { value: 'nenhum', label: 'Nenhum' },
  { value: 'basico', label: 'Básico' },
  { value: 'intermediario', label: 'Intermediário' },
  { value: 'avancado', label: 'Avançado' },
];

export const COURSE_GOAL_MAX_LENGTH = 300;

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  birth_date?: string | null;
  education_level?: EducationLevel | null;
  computer_knowledge_level?: ComputerKnowledgeLevel | null;
  /** Objetivo/motivação do aluno com o curso (opcional, até 300 caracteres). */
  course_goal?: string | null;
  /** Exclusivo para controle interno no /admin (não exposto na área do aluno). */
  is_church_member?: boolean;
  role: Role;
  is_active: boolean;
  preferred_course_id?: string | null;
  created_at: string;
}

export interface Course {
  id: string;
  title: string;
  description: string | null;
  instructor_name: string | null;
  thumbnail_url: string | null;
  enrollment_status?: CourseEnrollmentStatus;
  is_hidden: boolean;
  created_at: string;
}

export interface Enrollment {
  id: string;
  user_id: string;
  course_id: string;
  status: EnrollmentStatus;
  study_modality?: StudyModality | null;
  absence_unlocked_until?: string | null;
  requested_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  rejection_reason: string | null;
  created_at: string;
}

export interface Module {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_hidden: boolean;
  created_at?: string;
}

export interface LessonVideoItem {
  id: string;
  title: string;
  url: string;
  duration_seconds: number;
  start_seconds: number | null;
  end_seconds: number | null;
}

export interface Lesson {
  id: string;
  module_id: string;
  title: string;
  description: string | null;
  lesson_type?: LessonType;
  session_at?: string | null;
  session_location?: string | null;
  video_embed_url: string | null;
  extra_videos?: LessonVideoItem[] | null;
  material_url: string | null;
  duration_seconds: number;
  start_seconds: number | null;
  end_seconds: number | null;
  order_index: number;
  release_mode: ReleaseMode;
  release_at: string | null;
  launched_at?: string | null;
  created_at?: string;
}

/** Linha retornada pela RPC get_course_lessons (sem link do vídeo). */
export interface LessonOutline {
  id: string;
  module_id: string;
  title: string;
  description: string | null;
  lesson_type?: LessonType;
  session_at?: string | null;
  session_location?: string | null;
  duration_seconds: number;
  start_seconds: number | null;
  end_seconds: number | null;
  order_index: number;
  release_mode: ReleaseMode;
  release_at: string | null;
  launched_at?: string | null;
  is_available: boolean;
}

export interface LessonProgress {
  id: string;
  user_id: string;
  lesson_id: string;
  watched_seconds: number;
  completed: boolean;
  completed_at: string | null;
  updated_at?: string;
}

export const LESSON_NOTE_MAX_LENGTH = 10_000;

export interface LessonNote {
  id: string;
  user_id: string;
  lesson_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export type ChatSenderRole = 'student' | 'instructor';
export const COURSE_MESSAGE_MAX_LENGTH = 2000;

export interface CourseMessage {
  id: string;
  student_id: string;
  course_id: string;
  lesson_id: string | null;
  sender_id: string;
  sender_role: ChatSenderRole;
  sender_name?: string | null;
  message: string;
  read_by_student_at?: string | null;
  read_by_admin_at?: string | null;
  created_at: string;
}

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
  updated_at: string;
}

export type LessonStatus = 'completed' | 'available' | 'locked';

export interface CourseExam {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  passing_score: number;
  max_attempts: number | null;
  require_all_lessons: boolean;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface ExamQuestion {
  id: string;
  exam_id: string;
  question_text: string;
  options: string[];
  correct_option_index: number;
  order_index: number;
  created_at?: string;
}

/** Questão retornada para o aluno via RPC get_course_exam_questions (SEM gabarito). */
export interface StudentExamQuestion {
  id: string;
  exam_id: string;
  question_text: string;
  options: string[];
  order_index: number;
}

export interface ExamAttempt {
  id: string;
  exam_id: string;
  user_id: string;
  answers: Record<string, number>;
  score_percent: number;
  correct_count: number;
  total_questions: number;
  passed: boolean;
  submitted_at: string;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_label: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface TypingScore {
  id: string;
  course_id: string;
  user_id: string;
  score: number;
  wpm: number;
  accuracy: number;
  wave: number;
  words_destroyed: number;
  created_at: string;
}

export interface TypingLeaderboardEntry {
  rank_position: number;
  user_id: string;
  student_name: string;
  best_score: number;
  best_wpm: number;
  best_accuracy: number;
  best_wave: number;
  words_destroyed: number;
  games_played: number;
  achieved_at: string;
}
