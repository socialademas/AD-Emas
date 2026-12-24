export type Role = 'student' | 'admin';
export type ReleaseMode = 'locked' | 'unlocked' | 'scheduled';
export type EnrollmentStatus = 'pending' | 'approved' | 'rejected';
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
  is_hidden: boolean;
  created_at: string;
}

export interface Enrollment {
  id: string;
  user_id: string;
  course_id: string;
  status: EnrollmentStatus;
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

export interface Lesson {
  id: string;
  module_id: string;
  title: string;
  description: string | null;
  video_embed_url: string | null;
  material_url: string | null;
  duration_seconds: number;
  start_seconds: number | null;
  end_seconds: number | null;
  order_index: number;
  release_mode: ReleaseMode;
  release_at: string | null;
  created_at?: string;
}

/** Linha retornada pela RPC get_course_lessons (sem link do vídeo). */
export interface LessonOutline {
  id: string;
  module_id: string;
  title: string;
  description: string | null;
  duration_seconds: number;
  start_seconds: number | null;
  end_seconds: number | null;
  order_index: number;
  release_mode: ReleaseMode;
  release_at: string | null;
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

export type LessonStatus = 'completed' | 'available' | 'locked';
