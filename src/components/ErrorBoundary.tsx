import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import Logo from './Logo';

const CHUNK_RELOAD_KEY = 'ad_emas_chunk_reload_ts';

function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(msg);
}

/** Recarrega a página no máximo 1 vez a cada 15s quando um novo deploy atualiza hashes de chunks lazy. */
export function tryRecoverFromChunkError(): boolean {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? '0');
    const now = Date.now();
    if (now - last > 15_000) {
      sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    /* sessionStorage indisponível */
  }
  return false;
}

interface State {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Erro inesperado na interface.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isChunkLoadError(error) && tryRecoverFromChunkError()) {
      return;
    }
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    const homeHref = import.meta.env?.BASE_URL || '/';

    return (
      <div className="circuit-bg grid min-h-dvh place-items-center bg-navy-900 px-4 text-white">
        <div className="card max-w-md p-6 text-center sm:p-8">
          <Logo stacked size={56} className="mb-6" />
          <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-amber-400" />
          <h1 className="text-xl font-bold">Não foi possível carregar esta tela</h1>
          <p className="mt-2 text-sm text-slate-300">
            Pode ter ocorrido uma oscilação de rede ou uma atualização recente da plataforma.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary"
            >
              <RotateCcw className="h-4 w-4" /> Recarregar página
            </button>
            <a href={homeHref} className="btn-secondary">
              Ir para o início
            </a>
          </div>
        </div>
      </div>
    );
  }
}
