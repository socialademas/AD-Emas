import type { LessonOutline, LessonProgress, LessonStatus, ReleaseMode } from '../types/database';
import { formatReleaseDate } from './format';

interface Timing {
  duration_seconds: number;
  start_seconds: number | null;
  end_seconds: number | null;
}

export function hasClip(l: Pick<Timing, 'start_seconds' | 'end_seconds'>): boolean {
  return l.start_seconds != null && l.end_seconds != null && l.end_seconds > l.start_seconds;
}

/** Tempo útil da aula: recorte (end - start) ou duração total. */
export function usefulDuration(l: Timing): number {
  if (hasClip(l)) return (l.end_seconds as number) - (l.start_seconds as number);
  return Math.max(0, l.duration_seconds || 0);
}

/** Segundos mínimos assistidos para liberar "Concluir aula" (50%). */
export function requiredSeconds(useful: number): number {
  return Math.floor(useful * 0.5);
}

export function isReleased(mode: ReleaseMode, releaseAt: string | null, now = Date.now()): boolean {
  if (mode === 'unlocked') return true;
  if (mode === 'scheduled' && releaseAt) return new Date(releaseAt).getTime() <= now;
  return false;
}

export function lessonStatus(
  lesson: Pick<LessonOutline, 'release_mode' | 'release_at'>,
  progress: LessonProgress | undefined,
): LessonStatus {
  if (progress?.completed) return 'completed';
  return isReleased(lesson.release_mode, lesson.release_at) ? 'available' : 'locked';
}

export function lockReason(lesson: Pick<LessonOutline, 'release_mode' | 'release_at'>): string {
  if (lesson.release_mode === 'scheduled' && lesson.release_at) {
    return `Disponível em ${formatReleaseDate(lesson.release_at)}`;
  }
  return 'Ainda não liberada';
}

export function percent(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((done / total) * 100);
}

export function completedCount(lessonIds: string[], progressMap: Map<string, LessonProgress>): number {
  return lessonIds.reduce((acc, id) => acc + (progressMap.get(id)?.completed ? 1 : 0), 0);
}

export function releaseLabel(mode: ReleaseMode, releaseAt: string | null): string {
  if (mode === 'unlocked') return 'Liberada';
  if (mode === 'scheduled') {
    if (!releaseAt) return 'Programada (sem data)';
    return isReleased(mode, releaseAt) ? `Liberada em ${formatReleaseDate(releaseAt)}` : `Programada: ${formatReleaseDate(releaseAt)}`;
  }
  return 'Bloqueada';
}

export const ABSENCE_LOCK_HOURS = 24;
export const ABSENCE_LOCK_MS = ABSENCE_LOCK_HOURS * 60 * 60 * 1000;
export const ABSENCE_LOCK_MESSAGE = 'Bloqueio por ausência, entre em contato com o professor';

export interface AbsenceLockInfo {
  /** IDs de todas as aulas bloqueadas por ausência (a aula vencida + todas as subsequentes em cascata). */
  lockedLessonIds: Set<string>;
  /** A primeira aula que venceu o prazo de 24h e disparou o bloqueio em cascata. */
  triggerLesson: LessonOutline | null;
  /** Timestamp ISO do prazo vencido (lançamento + 24h). */
  deadlineIso: string | null;
}

/**
 * Calcula o bloqueio por ausência (24h após o lançamento da aula + efeito cascata nas aulas seguintes).
 * - Administradores nunca sofrem bloqueio.
 * - Se o professor concedeu janela de desbloqueio (absence_unlocked_until > now), o bloqueio fica suspenso.
 * - Considera max(launched_at, enrollmentStartIso) para não punir alunos recém-matriculados.
 */
export function computeAbsenceLock(
  orderedLessons: LessonOutline[],
  progressMap: Map<string, LessonProgress>,
  options: {
    isAdmin?: boolean;
    enrollmentStartIso?: string | null;
    absenceUnlockedUntil?: string | null;
    now?: number;
  } = {},
): AbsenceLockInfo {
  const empty: AbsenceLockInfo = { lockedLessonIds: new Set(), triggerLesson: null, deadlineIso: null };
  if (options.isAdmin || orderedLessons.length === 0) return empty;

  const now = options.now ?? Date.now();
  if (options.absenceUnlockedUntil) {
    const unlockTs = new Date(options.absenceUnlockedUntil).getTime();
    if (Number.isFinite(unlockTs) && unlockTs > now) return empty;
  }

  const enrStartTs = options.enrollmentStartIso ? new Date(options.enrollmentStartIso).getTime() : 0;
  const validEnrStart = Number.isFinite(enrStartTs) ? enrStartTs : 0;

  let triggerIndex = -1;
  let triggerLesson: LessonOutline | null = null;
  let deadlineIso: string | null = null;

  for (let i = 0; i < orderedLessons.length; i++) {
    const lesson = orderedLessons[i];
    if (!isReleased(lesson.release_mode, lesson.release_at, now)) continue;
    if (progressMap.get(lesson.id)?.completed) continue;

    const rawLaunch =
      lesson.launched_at ?? (lesson.release_mode === 'scheduled' ? lesson.release_at : null);
    if (!rawLaunch) continue;

    const launchTs = new Date(rawLaunch).getTime();
    if (!Number.isFinite(launchTs)) continue;

    const effectiveStart = Math.max(launchTs, validEnrStart);
    const deadlineTs = effectiveStart + ABSENCE_LOCK_MS;

    if (now > deadlineTs) {
      triggerIndex = i;
      triggerLesson = lesson;
      deadlineIso = new Date(deadlineTs).toISOString();
      break;
    }
  }

  if (triggerIndex === -1) return empty;

  // Efeito cascata: bloqueia a aula que venceu as 24h e TODAS as aulas subsequentes
  const lockedLessonIds = new Set<string>();
  for (let i = triggerIndex; i < orderedLessons.length; i++) {
    lockedLessonIds.add(orderedLessons[i].id);
  }

  return { lockedLessonIds, triggerLesson, deadlineIso };
}
