import { useEffect, useState } from 'react';
import { Download, Monitor, PlusSquare, RefreshCw, Share, Smartphone, X } from 'lucide-react';
import {
  applyServiceWorkerUpdate,
  getDeferredInstallPrompt,
  isIosSafari,
  isStandaloneDisplayMode,
  triggerNativeInstall,
} from '../lib/pwa';
import { assetUrl } from '../lib/format';
import { Modal } from './ui';

const DISMISS_KEY = 'ad_emas_pwa_popup_dismissed_at';
const DISMISS_HOURS = 24;

function wasRecentlyDismissed(): boolean {
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < DISMISS_HOURS * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export default function InstallAppPrompt() {
  const [nativeReady, setNativeReady] = useState(() => Boolean(getDeferredInstallPrompt()));
  const [iosDevice, setIosDevice] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [popupVisible, setPopupVisible] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  const runInstall = async () => {
    if (getDeferredInstallPrompt()) {
      setInstalling(true);
      try {
        const outcome = await triggerNativeInstall();
        setNativeReady(Boolean(getDeferredInstallPrompt()));
        if (outcome === 'accepted') {
          setInstalled(true);
          setPopupVisible(false);
          setGuideModalOpen(false);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }

    setPopupVisible(false);
    setGuideModalOpen(true);
  };

  useEffect(() => {
    if (isStandaloneDisplayMode()) {
      setInstalled(true);
      return;
    }

    setIosDevice(isIosSafari());
    setNativeReady(Boolean(getDeferredInstallPrompt()));

    const timer = window.setTimeout(() => {
      if (!wasRecentlyDismissed()) {
        setPopupVisible(true);
      }
    }, 1000);

    const onInstallReady = () => {
      setNativeReady(true);
      if (!wasRecentlyDismissed()) {
        setPopupVisible(true);
      }
    };

    const onInstalled = () => {
      setInstalled(true);
      setNativeReady(false);
      setPopupVisible(false);
      setGuideModalOpen(false);
    };

    const onOpenInstallTrigger = () => {
      void runInstall();
    };

    const onUpdateAvailable = () => {
      setUpdateAvailable(true);
    };

    window.addEventListener('pwa-install-ready', onInstallReady);
    window.addEventListener('pwa-installed', onInstalled);
    window.addEventListener('pwa-open-install', onOpenInstallTrigger);
    window.addEventListener('pwa-update-available', onUpdateAvailable);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pwa-install-ready', onInstallReady);
      window.removeEventListener('pwa-installed', onInstalled);
      window.removeEventListener('pwa-open-install', onOpenInstallTrigger);
      window.removeEventListener('pwa-update-available', onUpdateAvailable);
    };
  }, []);

  const handleDismiss = () => {
    setPopupVisible(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  };

  return (
    <>
      {/* Aviso discreto de nova versão do Service Worker */}
      {updateAvailable && (
        <div
          className="fixed left-4 right-4 z-50 mx-auto max-w-md sm:left-auto sm:right-5"
          style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
          role="status"
        >
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-400/35 bg-navy-950/95 px-4 py-3 text-sm text-white shadow-2xl shadow-black/60 backdrop-blur-md">
            <span className="text-xs sm:text-sm">Nova versão da plataforma disponível.</span>
            <button
              type="button"
              onClick={applyServiceWorkerUpdate}
              className="btn-primary btn-sm shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Atualizar
            </button>
          </div>
        </div>
      )}

      {/* Pop-up flutuante indicando que o site pode ser instalado como aplicativo */}
      {!installed && popupVisible && !updateAvailable && (
        <div
          className="fixed left-3 right-3 z-50 mx-auto max-w-sm sm:left-auto sm:right-5"
          style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
          role="dialog"
          aria-label="Instalar aplicativo AD Emas Cursos"
        >
          <div className="animate-fade-up rounded-2xl border border-sky-400/35 bg-navy-950/95 p-4 shadow-2xl shadow-black/70 ring-1 ring-white/10 backdrop-blur-md">
            <div className="flex items-start gap-3">
              <img
                src={assetUrl('/icons/icon-192.png')}
                alt="Ícone do aplicativo AD Emas Cursos"
                className="h-12 w-12 shrink-0 rounded-xl ring-1 ring-sky-400/30"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-white">Instale nosso aplicativo</p>
                  <button
                    type="button"
                    onClick={handleDismiss}
                    aria-label="Fechar aviso de instalação"
                    className="-mr-1 -mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                  {nativeReady
                    ? 'Instale agora com 1 clique para abrir em tela cheia, como um app.'
                    : 'Este site pode ser instalado no seu celular ou computador para abrir em tela cheia, como um app.'}
                </p>
              </div>
            </div>

            <div className="mt-3.5 flex items-center justify-end gap-2">
              <button type="button" onClick={handleDismiss} className="btn-ghost btn-sm">
                Agora não
              </button>
              <button
                type="button"
                onClick={() => void runInstall()}
                disabled={installing}
                className="btn-primary btn-sm"
              >
                <Download className="h-3.5 w-3.5" />
                Instalar aplicativo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal com instruções simples (iOS Safari + Android/Computador) */}
      <Modal
        open={guideModalOpen}
        onClose={() => setGuideModalOpen(false)}
        title={iosDevice ? 'Instalar aplicativo no iPhone / iPad' : 'Como instalar o aplicativo'}
        footer={
          <button type="button" className="btn-primary" onClick={() => setGuideModalOpen(false)}>
            Entendi
          </button>
        }
      >
        {iosDevice ? (
          <div className="space-y-4 text-sm text-slate-200">
            <p className="text-slate-300">
              No Safari do iOS, siga estes 3 passos rápidos para instalar a plataforma na sua tela de início:
            </p>

            <ol className="space-y-3">
              <li className="flex items-start gap-3 rounded-xl border border-white/10 bg-navy-950/60 p-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300">
                  1
                </span>
                <div className="flex-1">
                  <p className="font-medium text-white">Toque no botão Compartilhar</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                    <Share className="h-3.5 w-3.5 text-sky-400" /> Ícone de quadrado com seta para cima na barra do Safari.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-xl border border-white/10 bg-navy-950/60 p-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300">
                  2
                </span>
                <div className="flex-1">
                  <p className="font-medium text-white">Escolha "Adicionar à Tela de Início"</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                    <PlusSquare className="h-3.5 w-3.5 text-sky-400" /> Role as opções até encontrar o ícone com o sinal +.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-xl border border-white/10 bg-navy-950/60 p-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300">
                  3
                </span>
                <div className="flex-1">
                  <p className="font-medium text-white">Toque em "Adicionar"</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                    <Smartphone className="h-3.5 w-3.5 text-sky-400" /> O ícone da AD Emas aparecerá junto aos seus apps.
                  </p>
                </div>
              </li>
            </ol>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-slate-200">
            <p className="text-slate-300">
              Você pode instalar a plataforma <strong>AD Emas Cursos</strong> direto pelo navegador:
            </p>

            <div className="rounded-xl border border-white/10 bg-navy-950/60 p-3.5">
              <p className="flex items-center gap-2 font-semibold text-white">
                <Monitor className="h-4 w-4 text-sky-400" /> No computador (Chrome ou Edge)
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Clique no ícone de <strong>Instalar aplicativo</strong> (monitor com seta para baixo) no canto direito
                da barra de endereço e confirme em <strong>Instalar</strong>.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-navy-950/60 p-3.5">
              <p className="flex items-center gap-2 font-semibold text-white">
                <Smartphone className="h-4 w-4 text-sky-400" /> No celular Android (Chrome)
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Toque no menu <strong>⋮</strong> (três pontinhos) no topo do navegador e escolha{' '}
                <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-navy-950/60 p-3.5">
              <p className="flex items-center gap-2 font-semibold text-white">
                <Share className="h-4 w-4 text-sky-400" /> No iPhone / iPad (Safari)
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Toque em <strong>Compartilhar</strong> na barra do Safari e selecione{' '}
                <strong>Adicionar à Tela de Início</strong>.
              </p>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
