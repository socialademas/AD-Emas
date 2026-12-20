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
