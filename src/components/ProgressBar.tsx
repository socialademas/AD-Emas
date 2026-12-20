interface ProgressBarProps {
  value: number; // 0..100
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  showValue?: boolean;
  className?: string;
  detail?: string;
}

export default function ProgressBar({ value, label, size = 'md', showValue = true, className = '', detail }: ProgressBarProps) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const h = size === 'sm' ? 'h-1.5' : size === 'lg' ? 'h-3.5' : 'h-2.5';
  const done = v === 100;

  return (
    <div className={className}>
      {(label || showValue) && (
        <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
          <span className="font-medium text-slate-300">{label}</span>
          {showValue && (
            <span className={`font-bold tabular-nums ${done ? 'text-emerald-300' : 'text-sky-300'} ${size === 'lg' ? 'text-base' : ''}`}>
              {v}%
            </span>
          )}
        </div>
      )}
      <div
        className={`w-full overflow-hidden rounded-full bg-white/10 ${h}`}
        role="progressbar"
        aria-valuenow={v}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progresso'}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out ${
            done ? 'bg-gradient-to-r from-emerald-500 to-emerald-300' : 'bg-gradient-to-r from-sky-500 to-sky-300'
          }`}
          style={{ width: `${v}%` }}
        />
      </div>
      {detail && <p className="mt-1.5 text-xs text-slate-400">{detail}</p>}
    </div>
  );
}
