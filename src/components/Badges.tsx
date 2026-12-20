import { CalendarClock, EyeOff, Lock, Unlock } from 'lucide-react';
import type { ReleaseMode } from '../types/database';
import { formatReleaseDate } from '../lib/format';
import { isReleased } from '../lib/progress';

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
