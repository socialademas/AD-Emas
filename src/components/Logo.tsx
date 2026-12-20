import { useState } from 'react';
import { assetUrl } from '../lib/format';

interface LogoProps {
  size?: number;
  withText?: boolean;
  className?: string;
  stacked?: boolean;
}

/** Símbolo SVG provisório (usado caso /assets/logo-ad-emas.png não carregue). */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#f8f5ec" />
      <path
        d="M27 14c8 3 13 12 12 22-1 7-6 12-12 14m-6-6c4-4 14-6 24-1"
        fill="none"
        stroke="#0b1d3a"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function Logo({ size = 40, withText = true, className = '', stacked = false }: LogoProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div className={`flex items-center gap-3 ${stacked ? 'flex-col text-center' : ''} ${className}`}>
      {failed ? (
        <LogoMark size={size} />
      ) : (
        <img
          src={assetUrl('/assets/logo-ad-emas.png')}
          alt="Logo Assembleia de Deus — Emas - PB"
          width={size}
          height={size}
          className="rounded-full object-cover ring-1 ring-white/20"
          style={{ width: size, height: size }}
          onError={() => setFailed(true)}
        />
      )}
      {withText && (
        <div className="leading-tight">
          <div className="font-bold tracking-tight text-white">Assembleia de Deus</div>
          <div className="text-xs font-medium uppercase tracking-[0.18em] text-sky-300">Emas - PB</div>
        </div>
      )}
    </div>
  );
}
