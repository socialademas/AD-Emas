import { useEffect, useState } from 'react';
import { BookOpen, Download } from 'lucide-react';
import { isStandaloneDisplayMode } from '../lib/pwa';

export default function Footer() {
  const [canInstall, setCanInstall] = useState(false);

  useEffect(() => {
    if (isStandaloneDisplayMode()) return;
    setCanInstall(true);

    const onInstalled = () => setCanInstall(false);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  return (
    <footer className="safe-bottom border-t border-white/10 bg-navy-950/60">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-8 text-center">
        <p className="text-sm font-semibold text-white">Templo Central da Assembleia de Deus — Emas - PB</p>
        <p className="flex max-w-xl items-start gap-2 text-sm italic text-slate-300">
          <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
          <span>
            "Tudo o que fizerem, façam de todo o coração, como para o Senhor."{' '}
            <span className="not-italic font-medium text-sky-300">— Colossenses 3:23</span>
          </span>
        </p>
        {canInstall && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('pwa-open-install'))}
            className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 px-3.5 py-1.5 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/20"
          >
            <Download className="h-3.5 w-3.5" /> Instalar aplicativo
          </button>
        )}
        <div className="space-y-1 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} Plataforma de Cursos · Assembleia de Deus — Emas - PB</p>
          <p>
            Developed by <span className="font-semibold text-sky-300">Nexus Desenvolvimento</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
