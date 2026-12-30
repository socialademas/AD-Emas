import { CalendarClock, Clock, EyeOff, HelpCircle, Layers, Lock, MapPin, Monitor, MonitorPlay, Unlock } from 'lucide-react';
import type { CourseEnrollmentStatus, LessonType, ReleaseMode, StudyModality } from '../types/database';
import { formatReleaseDate } from '../lib/format';
import { isReleased } from '../lib/progress';

export type ModalityDisplayKey = StudyModality | 'mista' | 'indefinido';

const MODALITY_META: Record<
  ModalityDisplayKey,
  {
    label: string;
    description: string;
    classes: string;
    icon: typeof MapPin;
  }
> = {
  presencial: {
    label: 'Presencial',
    description: 'Modalidade de matrícula: Presencial (aulas no Templo Central)',
    classes: 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/40',
    icon: MapPin,
  },
  online: {
    label: 'Online',
    description: 'Modalidade de matrícula: Online (acompanhamento pela plataforma)',
    classes: 'bg-sky-500/15 text-sky-200 ring-1 ring-sky-400/40',
    icon: Monitor,
  },
  hibrido: {
    label: 'Híbrido',
    description: 'Modalidade de matrícula: Híbrido (atividades presenciais e online)',
    classes: 'bg-violet-500/15 text-violet-200 ring-1 ring-violet-400/40',
    icon: Layers,
  },
  mista: {
    label: 'Mista',
    description: 'Aluno matriculado em cursos com modalidades diferentes',
    classes: 'bg-violet-500/15 text-violet-200 ring-1 ring-violet-400/40',
    icon: Layers,
  },
  indefinido: {
    label: 'Sem modalidade',
    description: 'Modalidade de matrícula ainda não definida',
    classes: 'bg-white/5 text-slate-400 ring-1 ring-white/15',
    icon: HelpCircle,
  },
};

/** Resolve a modalidade consolidada quando um aluno possui 0, 1 ou mais matrículas ativas. */
export function resolveStudentOverallModality(
  modalities: (StudyModality | null | undefined)[],
): ModalityDisplayKey {
  const unique = new Set(modalities.filter((m): m is StudyModality => Boolean(m)));
  if (unique.size === 0) return 'indefinido';
  if (unique.size === 1) return [...unique][0];
  return 'mista';
}

export function ModalityBadge({
  modality,
  size = 'sm',
}: {
  modality?: StudyModality | 'mista' | 'indefinido' | null;
  size?: 'sm' | 'md';
}) {
  const key: ModalityDisplayKey =
    modality && modality in MODALITY_META ? (modality as ModalityDisplayKey) : 'indefinido';
  const meta = MODALITY_META[key];
  const Icon = meta.icon;
  const sizeClass = size === 'md' ? 'px-2.5 py-1 text-xs' : '';

  return (
    <span
      className={`badge ${meta.classes} ${sizeClass}`}
      title={meta.description}
      aria-label={meta.description}
    >
      <Icon className={size === 'md' ? 'h-3.5 w-3.5 shrink-0' : 'h-3 w-3 shrink-0'} />
      {meta.label}
    </span>
  );
}

export function CourseStatusBadge({
  status,
  backdrop = false,
}: {
  status?: CourseEnrollmentStatus | null;
  backdrop?: boolean;
}) {
  const s: CourseEnrollmentStatus = status === 'soon' || status === 'closed' ? status : 'open';
  const bgExtra = backdrop ? 'backdrop-blur-md ' : '';

  if (s === 'closed') {
    return (
      <span
        className={`badge ${bgExtra}border border-red-400/40 bg-red-500/20 text-red-200`}
        aria-label="Status do curso: Inscrições Encerradas"
      >
        <Lock className="h-3 w-3 shrink-0" /> Inscrições Encerradas
      </span>
    );
  }

  if (s === 'soon') {
    return (
      <span
        className={`badge ${bgExtra}border border-amber-400/40 bg-amber-500/20 text-amber-200`}
        aria-label="Status do curso: Inscrições em Breve"
      >
        <Clock className="h-3 w-3 shrink-0" /> Inscrições em Breve
      </span>
    );
  }

  return (
    <span
      className={`badge ${bgExtra}border border-[#00B8FF]/45 bg-[#00B8FF]/15 text-[#38bdf8]`}
      aria-label="Status do curso: Inscrições Abertas"
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#00B8FF]" />
      Inscrições Abertas
    </span>
  );
}

export function LessonTypeBadge({ type, showOnline = false }: { type?: LessonType | null; showOnline?: boolean }) {
  if (type === 'in_person') {
    return (
      <span className="badge bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/35">
        <MapPin className="h-3 w-3" /> Presencial
      </span>
    );
  }
  if (!showOnline) return null;
  return (
    <span className="badge bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30">
      <MonitorPlay className="h-3 w-3" /> Online
    </span>
  );
}

export function HiddenBadge() {
  return (
    <span className="badge bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30">
      <EyeOff className="h-3 w-3" /> Oculto
    </span>
  );
}

export function ReleaseBadge({ mode, releaseAt }: { mode: ReleaseMode; releaseAt: string | null }) {
  if (mode === 'unlocked') {
    return (
      <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
        <Unlock className="h-3 w-3" /> Liberada
      </span>
    );
  }
  if (mode === 'scheduled') {
    const released = isReleased(mode, releaseAt);
    return (
      <span
        className={`badge ring-1 ${
          released ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' : 'bg-violet-500/15 text-violet-300 ring-violet-500/30'
        }`}
      >
        <CalendarClock className="h-3 w-3" />
        {releaseAt ? (released ? `Liberada ${formatReleaseDate(releaseAt)}` : `Agendada ${formatReleaseDate(releaseAt)}`) : 'Agendada (sem data)'}
      </span>
    );
  }
  return (
    <span className="badge bg-red-500/15 text-red-300 ring-1 ring-red-500/30">
      <Lock className="h-3 w-3" /> Bloqueada
    </span>
  );
}
