import { supabase, isLocalMode } from './supabase';
import { appUrl, assetUrl } from './format';

const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() || '';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Solicita permissão de notificação ao navegador/celular e, quando VAPID_PUBLIC_KEY
 * e Service Worker estiverem disponíveis, registra a inscrição Web Push no Supabase
 * para entrega mesmo com o aplicativo fechado.
 */
export async function enableChatPushNotifications(userId: string): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  webPushSubscribed: boolean;
  message: string;
}> {
  if (!isNotificationSupported()) {
    return {
      ok: false,
      permission: 'unsupported',
      webPushSubscribed: false,
      message: 'Este navegador não suporta notificações push.',
    };
  }

  let permission = window.Notification.permission;
  if (permission === 'default') {
    permission = await window.Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      webPushSubscribed: false,
      message:
        permission === 'denied'
          ? 'As notificações foram bloqueadas no navegador. Libere nas configurações do site.'
          : 'Permissão de notificação não concedida.',
    };
  }

  let webPushSubscribed = false;

  if (!isLocalMode && VAPID_PUBLIC_KEY && 'serviceWorker' in navigator && 'PushManager' in window) {
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
        });
      }

      const json = sub.toJSON();
      const endpoint = sub.endpoint;
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;

      if (endpoint && p256dh && auth) {
        const { error } = await supabase.from('push_subscriptions').upsert(
          {
            user_id: userId,
            endpoint,
            p256dh,
            auth,
            user_agent: navigator.userAgent.slice(0, 240),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,endpoint' },
        );
        if (!error) webPushSubscribed = true;
      }
    } catch (err) {
      console.warn('Inscrição Web Push opcional não concluída:', err);
    }
  }

  return {
    ok: true,
    permission: 'granted',
    webPushSubscribed,
    message: webPushSubscribed
      ? 'Notificações ativadas! Você será avisado mesmo com o app fechado.'
      : 'Notificações ativadas neste navegador!',
  };
}

/** Exibe notificação do sistema/navegador quando o usuário já concedeu permissão. */
export async function showLocalPushNotification(opts: {
  title: string;
  body: string;
  route: string;
  tag?: string;
}): Promise<void> {
  if (!isNotificationSupported() || window.Notification.permission !== 'granted') return;

  const icon = assetUrl('/icons/icon-192.png');
  const url = appUrl(opts.route);

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(opts.title, {
          body: opts.body,
          icon,
          badge: icon,
          tag: opts.tag ?? 'ad-emas-chat',
          data: { url },
        });
        return;
      }
    }
    const n = new window.Notification(opts.title, {
      body: opts.body,
      icon,
      tag: opts.tag ?? 'ad-emas-chat',
    });
    n.onclick = () => {
      window.focus();
      window.location.href = url;
    };
  } catch {
    // ignore OS notification failure
  }
}

/** Dispara a Edge Function send-chat-push em segundo plano (best-effort, não quebra o envio da mensagem). */
export function triggerRemoteChatPush(messageId: string): void {
  if (isLocalMode) return;
  void supabase.functions
    .invoke('send-chat-push', {
      body: { message_id: messageId },
    })
    .catch(() => {
      // Silencioso caso a Edge Function/VAPID ainda não esteja configurada
    });
}
