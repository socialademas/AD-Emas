import { useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { enableChatPushNotifications, getNotificationPermission } from '../lib/pushNotifications';
import { Spinner, useToast } from './ui';

interface NotificationBellToggleProps {
  compact?: boolean;
  className?: string;
}

export default function NotificationBellToggle({ compact = false, className = '' }: NotificationBellToggleProps) {
  const { user } = useAuth();
  const toast = useToast();
  const [permission, setPermission] = useState(() => getNotificationPermission());
  const [loading, setLoading] = useState(false);

  if (permission === 'unsupported' || !user) return null;

  const handleEnable = async () => {
    setLoading(true);
    const res = await enableChatPushNotifications(user.id);
    setPermission(res.permission);
    setLoading(false);
    toast(res.ok ? 'success' : 'info', res.message);
  };

  if (permission === 'granted') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 ${className}`}
        title="Notificações de novas mensagens ativadas"
      >
        <BellRing className="h-3.5 w-3.5 shrink-0" />
        {!compact && <span>Alertas ativos</span>}
      </span>
    );
  }

  if (permission === 'denied') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-400 ${className}`}
        title="Notificações bloqueadas nas configurações do navegador"
      >
        <BellOff className="h-3.5 w-3.5 shrink-0" />
        {!compact && <span>Alertas bloqueados</span>}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void handleEnable()}
      disabled={loading}
      className={`inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition-colors hover:bg-sky-500/20 ${className}`}
      title="Ativar notificações no navegador/celular para novas mensagens"
    >
      {loading ? <Spinner className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5 shrink-0" />}
      {!compact && <span>Ativar alertas</span>}
    </button>
  );
}
