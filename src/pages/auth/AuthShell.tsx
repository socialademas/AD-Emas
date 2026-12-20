import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import Logo from '../../components/Logo';

export default function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="circuit-bg flex min-h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <Link to="/" className="mb-6 inline-flex items-center gap-1.5 self-start text-sm text-slate-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Voltar ao início
        </Link>
        <div className="animate-fade-up card p-6 sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <Logo stacked size={64} withText={false} />
            <p className="mt-3 text-sm font-semibold text-white">Assembleia de Deus — Emas - PB</p>
            <h1 className="mt-4 text-2xl font-bold">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
          </div>
          {children}
        </div>
      </div>
      <div className="space-y-1 px-4 pb-6 text-center text-xs text-slate-500">
        <p className="italic">"Tudo o que fizerem, façam de todo o coração, como para o Senhor." — Colossenses 3:23</p>
        <p>
          Developed by <span className="font-semibold text-sky-300/85">Nexus Desenvolvimento</span>
        </p>
      </div>
    </div>
  );
}
