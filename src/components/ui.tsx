import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, GripHorizontal, Info, Loader2, X } from 'lucide-react';

/* ----------------------------- Spinner ----------------------------- */

export function Spinner({ className = 'h-5 w-5 text-sky-400' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-label="Carregando" />;
}

export function FullPageSpinner() {
  return (
    <div className="grid min-h-dvh place-items-center bg-navy-900">
      <Spinner className="h-8 w-8 text-sky-400" />
    </div>
  );
}

export function PageLoader() {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <Spinner className="h-7 w-7 text-sky-400" />
    </div>
  );
}

/* ----------------------------- Alert ------------------------------- */

export function Alert({
  type = 'error',
  children,
  className = '',
}: {
  type?: 'error' | 'success' | 'info' | 'warning';
  children: ReactNode;
  className?: string;
}) {
  const styles = {
    error: 'border-red-500/30 bg-red-500/10 text-red-200',
    success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
    info: 'border-sky-500/30 bg-sky-500/10 text-sky-100',
    warning: 'border-amber-500/30 bg-amber-500/10 text-amber-100',
  }[type];
  const Icon = type === 'success' ? CheckCircle2 : type === 'info' ? Info : AlertCircle;
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${styles} ${className}`} role="alert">
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1 break-words">{children}</div>
    </div>
  );
}

/* ----------------------------- Empty ------------------------------- */

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-sky-500/10 text-sky-300">{icon}</div>}
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <div className="mt-1.5 max-w-md text-sm text-slate-300">{children}</div>}
    </div>
  );
}

/* ----------------------------- Modal ------------------------------- */

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  draggable = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg' | 'xl';
  draggable?: boolean;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!open) {
      setOffset({ x: 0, y: 0 });
      setDragging(false);
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const handleHeaderPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggable) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return;

    const dialog = dialogRef.current;
    if (!dialog) return;

    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const originX = offset.x;
    const originY = offset.y;
    const rect = dialog.getBoundingClientRect();

    // Limites para impedir que a barra de título saia totalmente da tela
    const minDx = -(rect.right - 80);
    const maxDx = window.innerWidth - rect.left - 80;
    const minDy = -(rect.top - 8);
    const maxDy = window.innerHeight - rect.top - 56;

    setDragging(true);

    const onMove = (ev: PointerEvent) => {
      const dx = Math.min(maxDx, Math.max(minDx, ev.clientX - startX));
      const dy = Math.min(maxDy, Math.max(minDy, ev.clientY - startY));
      setOffset({ x: originX + dx, y: originY + dy });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      setDragging(false);
      dragCleanupRef.current = null;
    };

    const onEnd = () => {
      cleanup();
    };

    dragCleanupRef.current?.();
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    dragCleanupRef.current = cleanup;
  };

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;

    const focusInitial = () => {
      const root = dialogRef.current;
      if (!root) return;
      const firstInput = root.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), select:not([disabled])');
      if (firstInput) {
        firstInput.focus();
        return;
      }
      const focusables = root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusables.length > 0) focusables[0].focus();
      else root.focus();
    };

    const raf = window.requestAnimationFrame(focusInitial);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const nodes = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
        if (nodes.length === 0) {
          e.preventDefault();
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey && (active === first || !dialogRef.current.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocus?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  const width = size === 'xl' ? 'max-w-4xl' : size === 'lg' ? 'max-w-2xl' : 'max-w-lg';
  const isMoved = draggable && (offset.x !== 0 || offset.y !== 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`relative flex w-full ${width} justify-center`}
        style={isMoved ? { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` } : undefined}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className={`animate-fade-up relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl border border-white/15 bg-navy-800 shadow-2xl outline-none sm:rounded-2xl ${
            dragging ? 'ring-2 ring-sky-400/50' : ''
          }`}
        >
          <div
            onPointerDown={handleHeaderPointerDown}
            onDoubleClick={draggable ? () => setOffset({ x: 0, y: 0 }) : undefined}
            title={draggable ? 'Arraste para mover a janela (clique duplo para centralizar)' : undefined}
            className={`flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4 ${
              draggable ? 'touch-none select-none cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              {draggable && <GripHorizontal className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />}
              <h2 id={titleId} className="truncate text-lg font-semibold">
                {title}
              </h2>
            </div>
            <button type="button" className="btn-ghost btn-sm shrink-0" onClick={onClose} aria-label="Fechar janela">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
          {footer && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- Confirm ----------------------------- */

interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}

const ConfirmContext = createContext<(o: ConfirmOptions) => Promise<boolean>>(() => Promise.resolve(false));

/* ----------------------------- Toast ------------------------------- */

interface Toast {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

const ToastContext = createContext<(type: Toast['type'], message: string) => void>(() => {});

export function UIProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirmState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);

  const toast = useCallback((type: Toast['type'], message: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, type, message }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const confirm = useCallback(
    (o: ConfirmOptions) => new Promise<boolean>((resolve) => setConfirmState({ ...o, resolve })),
    [],
  );

  const close = (v: boolean) => {
    confirmState?.resolve(v);
    setConfirmState(null);
  };

  return (
    <ToastContext.Provider value={toast}>
      <ConfirmContext.Provider value={confirm}>
        {children}
        <Modal
          open={Boolean(confirmState)}
          onClose={() => close(false)}
          title={confirmState?.title ?? ''}
          footer={
            <>
              <button type="button" className="btn-secondary" onClick={() => close(false)}>
                Cancelar
              </button>
              <button type="button" className={confirmState?.danger ? 'btn-danger' : 'btn-primary'} onClick={() => close(true)}>
                {confirmState?.confirmLabel ?? 'Confirmar'}
              </button>
            </>
          }
        >
          <div className="text-sm text-slate-300">{confirmState?.message}</div>
        </Modal>
        <div
          className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`animate-fade-up pointer-events-auto flex max-w-md items-center gap-2 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur ${
                t.type === 'success'
                  ? 'border-emerald-500/30 bg-emerald-950/90 text-emerald-100'
                  : t.type === 'error'
                    ? 'border-red-500/30 bg-red-950/90 text-red-100'
                    : 'border-sky-500/30 bg-navy-800/95 text-sky-100'
              }`}
            >
              {t.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : t.type === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
              ) : (
                <Info className="h-4 w-4 shrink-0" />
              )}
              <span className="break-words">{t.message}</span>
            </div>
          ))}
        </div>
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
export const useConfirm = () => useContext(ConfirmContext);

/* ----------------------------- Toggle ------------------------------ */

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className={`inline-flex min-h-11 cursor-pointer items-center gap-2.5 py-1.5 text-sm ${disabled ? 'opacity-50' : ''}`}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 ${
          checked ? 'bg-sky-400' : 'bg-white/20'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ease-out ${
            checked ? 'translate-x-5' : ''
          }`}
        />
      </button>
      {label && <span className="text-slate-200">{label}</span>}
    </label>
  );
}
