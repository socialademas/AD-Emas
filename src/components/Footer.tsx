import { BookOpen } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-white/10 bg-navy-950/60">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-8 text-center">
        <p className="text-sm font-semibold text-white">Templo Central da Assembleia de Deus — Emas - PB</p>
        <p className="flex max-w-xl items-start gap-2 text-sm italic text-slate-300">
          <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
          <span>
            "Tudo o que fizerem, façam de todo o coração, como para o Senhor."{' '}
            <span className="not-italic font-medium text-sky-300">— Colossenses 3:23</span>
          </span>
        </p>
        <div className="space-y-1 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} Plataforma de Cursos · Assembleia de Deus — Emas - PB</p>
          <p>
            Developed by <span className="font-semibold text-sky-300/90">Nexus Desenvolvimento</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
