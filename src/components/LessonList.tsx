import { Link } from 'react-router-dom';
import { CalendarClock, Check, Clock, Lock, MapPin, Play, ShieldAlert } from 'lucide-react';
import type { LessonOutline, LessonProgress } from '../types/database';
import { ABSENCE_LOCK_MESSAGE, lessonStatus, lockReason, usefulDuration } from '../lib/progress';
import { formatSeconds, formatSessionDateTime } from '../lib/format';
import { LessonTypeBadge, ReleaseBadge } from './Badges';

interface LessonListProps {
  lessons: LessonOutline[];
  progressMap: Map<string, LessonProgress>;
  basePath: string; // /app/curso/:courseId/modulo/:moduleId
  isAdmin: boolean;
  activeId?: string;
  compact?: boolean;
  absenceLockedIds?: Set<string>;
  onAbsenceLockedClick?: (lesson: LessonOutline) => void;
}

export default function LessonList({
  lessons,
  progressMap,
  basePath,
  isAdmin,
  activeId,
  compact = false,
  absenceLockedIds,
  onAbsenceLockedClick,
}: LessonListProps) {
  if (lessons.length === 0) {
    return <p className="px-2 py-6 text-center text-sm text-slate-400">Nenhuma aula cadastrada neste módulo.</p>;
  }

  return (
    <ol className={compact ? 'space-y-1' : 'space-y-2'}>
      {lessons.map((l, i) => {
        const isInPerson = l.lesson_type === 'in_person';
        const status = lessonStatus(l, progressMap.get(l.id));
        const isAbsenceLocked = !isAdmin && Boolean(absenceLockedIds?.has(l.id));
        const openable = !isAbsenceLocked && (status !== 'locked' || isAdmin);
        const active = l.id === activeId;
        const dur = usefulDuration(l);

        const icon = isAbsenceLocked ? (
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-red-500/20 text-red-300"
            title={ABSENCE_LOCK_MESSAGE}
          >
            <ShieldAlert className="h-4 w-4" />
          </span>
        ) : status === 'completed' ? (
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-500/20 text-emerald-300"
            title={isInPerson ? 'Presença confirmada' : 'Assistida'}
          >
            <Check className="h-4 w-4" strokeWidth={3} />
          </span>
        ) : status === 'available' ? (
          isInPerson ? (
            <span
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-500/20 text-amber-300"
              title="Aula presencial — presença pendente"
            >
              <MapPin className="h-4 w-4" />
            </span>
          ) : (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sky-500/20 text-sky-300" title="Disponível">
              <Play className="h-3.5 w-3.5 translate-x-px" fill="currentColor" />
            </span>
          )
        ) : (
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/5 text-slate-400" title="Bloqueada">
            <Lock className="h-3.5 w-3.5" />
          </span>
        );

        const content = (
          <>
            {icon}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={`text-xs font-semibold tabular-nums ${active ? 'text-sky-300' : 'text-slate-400'}`}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span
                  className={`font-medium ${
                    isAbsenceLocked || (status === 'locked' && !isAdmin) ? 'text-slate-400' : 'text-white'
                  } ${compact ? 'text-sm' : ''}`}
                >
                  {l.title}
                </span>
                {isInPerson && <LessonTypeBadge type="in_person" />}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                {isInPerson && l.session_at && (
                  <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                    <CalendarClock className="h-3 w-3" /> {formatSessionDateTime(l.session_at)}
                  </span>
                )}
                {isInPerson && l.session_location && !compact && (
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <MapPin className="h-3 w-3 text-amber-300" /> {l.session_location}
                  </span>
                )}
                {dur > 0 && !isInPerson && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {formatSeconds(dur)}
                  </span>
                )}
                {isAbsenceLocked ? (
                  <span className="font-medium text-red-300">Bloqueio por ausência</span>
                ) : isInPerson ? (
                  status === 'completed' ? (
                    <span className="text-emerald-300">Presença confirmada</span>
                  ) : status === 'available' ? (
                    <span className="text-amber-300">Presença pendente</span>
                  ) : (
                    <span className="text-slate-400">🔒 {lockReason(l)}</span>
                  )
                ) : (
                  <>
                    {status === 'completed' && <span className="text-emerald-300">Assistida</span>}
                    {status === 'available' && <span className="text-sky-300">Disponível</span>}
                    {status === 'locked' && <span className="text-slate-400">🔒 {lockReason(l)}</span>}
                  </>
                )}
                {isAdmin && l.release_mode !== 'unlocked' && !compact && <ReleaseBadge mode={l.release_mode} releaseAt={l.release_at} />}
              </div>
            </div>
          </>
        );

        const base = `flex w-full items-center gap-3 rounded-xl border px-3 text-left ${compact ? 'py-2' : 'py-3 sm:px-4'} transition-colors`;
        const style = active
          ? 'border-sky-400/50 bg-sky-500/10'
          : isAbsenceLocked
            ? 'border-red-400/25 bg-red-500/[0.06] hover:border-red-400/50 hover:bg-red-500/10'
            : openable
              ? 'border-white/5 bg-white/[0.03] hover:border-sky-400/30 hover:bg-white/[0.06]'
              : 'border-white/5 bg-white/[0.02] cursor-not-allowed';

        return (
          <li key={l.id}>
            {isAbsenceLocked ? (
              <button
                type="button"
                onClick={() => onAbsenceLockedClick?.(l)}
                className={`${base} ${style}`}
                title={ABSENCE_LOCK_MESSAGE}
              >
                {content}
              </button>
            ) : openable ? (
              <Link to={`${basePath}/aula/${l.id}`} className={`${base} ${style}`} aria-current={active ? 'page' : undefined}>
                {content}
              </Link>
            ) : (
              <div className={`${base} ${style}`} aria-disabled="true" title={lockReason(l)}>
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
