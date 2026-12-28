import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isLocalMode, supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { canManageMessages } from '../lib/permissions';
import { ensurePushSubscription, showLocalPushNotification } from '../lib/pushNotifications';
import { useToast } from '../components/ui';
import type { CourseMessage } from '../types/database';

interface ChatNotificationsContextValue {
  /** Total de respostas do instrutor ainda não lidas pelo aluno logado */
  studentUnreadTotal: number;
  /** Mapa courseId -> quantidade de respostas não lidas pelo aluno */
  studentUnreadByCourse: Map<string, number>;
  /** Primeiro courseId com resposta não lida (atalho rápido no header do aluno) */
  firstUnreadCourseId: string | null;
  /** Total de conversas com dúvidas não lidas pela administração */
  adminUnreadThreadsCount: number;
  /** Mapa `${studentId}:${courseId}` -> quantidade de mensagens não lidas pela administração */
  adminUnreadByThread: Map<string, number>;
  /** Marca as mensagens da conversa como lidas para o usuário atual (aluno ou admin) */
  markThreadAsRead: (studentId: string, courseId: string) => Promise<void>;
  /** Recarrega contadores sob demanda */
  refreshNotifications: () => Promise<void>;
}

const ChatNotificationsContext = createContext<ChatNotificationsContextValue | null>(null);

export function ChatNotificationsProvider({ children }: { children: ReactNode }) {
  const { user, role } = useAuth();
  const toast = useToast();
  const allowAdminMessages = canManageMessages(role);

  const [studentUnreadByCourse, setStudentUnreadByCourse] = useState<Map<string, number>>(new Map());
  const [adminUnreadByThread, setAdminUnreadByThread] = useState<Map<string, number>>(new Map());
  const seenMessageIdsRef = useRef<Set<string>>(new Set());

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setStudentUnreadByCourse(new Map());
      setAdminUnreadByThread(new Map());
      return;
    }

    try {
      // 1. Não lidas para o aluno (respostas do instrutor onde read_by_student_at IS NULL)
      const { data: studentRows, error: sErr } = await supabase
        .from('course_messages')
        .select('id, course_id, sender_role, read_by_student_at')
        .eq('student_id', user.id)
        .eq('sender_role', 'instructor');

      if (!sErr && studentRows) {
        const byCourse = new Map<string, number>();
        for (const r of studentRows as Pick<CourseMessage, 'id' | 'course_id' | 'read_by_student_at'>[]) {
          seenMessageIdsRef.current.add(r.id);
          if (!r.read_by_student_at) {
            byCourse.set(r.course_id, (byCourse.get(r.course_id) ?? 0) + 1);
          }
        }
        setStudentUnreadByCourse(byCourse);
      }

      // 2. Não lidas para a administração (dúvidas de alunos onde read_by_admin_at IS NULL)
      if (allowAdminMessages) {
        const { data: adminRows, error: aErr } = await supabase
          .from('course_messages')
          .select('id, student_id, course_id, sender_role, read_by_admin_at')
          .eq('sender_role', 'student');

        if (!aErr && adminRows) {
          const byThread = new Map<string, number>();
          for (const r of adminRows as Pick<CourseMessage, 'id' | 'student_id' | 'course_id' | 'read_by_admin_at'>[]) {
            seenMessageIdsRef.current.add(r.id);
            if (!r.read_by_admin_at) {
              const key = `${r.student_id}:${r.course_id}`;
              byThread.set(key, (byThread.get(key) ?? 0) + 1);
            }
          }
          setAdminUnreadByThread(byThread);
        }
      } else {
        setAdminUnreadByThread(new Map());
      }
    } catch {
      // Silencioso caso a migration ainda não tenha sido aplicada
    }
  }, [user, allowAdminMessages]);

  useEffect(() => {
    void refreshNotifications();
    if (!user) return;

    // Sincroniza inscrição Web Push automaticamente se o aparelho já tiver permissão concedida
    void ensurePushSubscription(user.id);

    const onUpdated = () => void refreshNotifications();
    window.addEventListener('course-messages-updated', onUpdated);

    // Polling discreto de contingência (caso Realtime oscile)
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshNotifications();
      }
    }, 20_000);

    return () => {
      window.removeEventListener('course-messages-updated', onUpdated);
      window.clearInterval(interval);
    };
  }, [user, refreshNotifications]);

  // Assinatura em tempo real (Supabase Realtime) para alertas instantâneos
  useEffect(() => {
    if (!user || isLocalMode) return;
    const channelApi = (supabase as unknown as { channel?: (name: string) => unknown }).channel;
    if (typeof channelApi !== 'function') return;

    const channel = supabase
      .channel(`chat-notifications-${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'course_messages' },
        (payload) => {
          const msg = payload.new as CourseMessage | undefined;
          if (!msg || !msg.id) return;
          if (seenMessageIdsRef.current.has(msg.id)) return;
          seenMessageIdsRef.current.add(msg.id);

          // Nova resposta do instrutor para este aluno
          if (msg.student_id === user.id && msg.sender_role === 'instructor' && msg.sender_id !== user.id) {
            void refreshNotifications();
            window.dispatchEvent(new Event('course-messages-updated'));
            toast('info', 'Você recebeu uma nova resposta do instrutor no chat de dúvidas!');
            void showLocalPushNotification({
              title: 'Nova resposta do instrutor',
              body: msg.message.slice(0, 120),
              route: `/app/curso/${msg.course_id}#duvidas`,
              tag: `chat-student-${msg.course_id}`,
            });
            return;
          }

          // Nova dúvida de aluno para a administração
          if (allowAdminMessages && msg.sender_role === 'student' && msg.sender_id !== user.id) {
            void refreshNotifications();
            window.dispatchEvent(new Event('course-messages-updated'));
            toast('info', 'Nova dúvida recebida de um aluno! Confira em Dúvidas.');
            void showLocalPushNotification({
              title: 'Nova dúvida de aluno — AD Emas',
              body: msg.message.slice(0, 120),
              route: '/admin/duvidas',
              tag: `chat-admin-${msg.student_id}-${msg.course_id}`,
            });
          }
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'course_messages' },
        () => {
          void refreshNotifications();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, allowAdminMessages, refreshNotifications, toast]);

  const markThreadAsRead = useCallback(
    async (studentId: string, courseId: string) => {
      if (!user) return;

      // Atualização otimista dos contadores na UI
      if (user.id === studentId) {
        setStudentUnreadByCourse((prev) => {
          if (!prev.has(courseId)) return prev;
          const copy = new Map(prev);
          copy.delete(courseId);
          return copy;
        });
      }
      if (allowAdminMessages) {
        const key = `${studentId}:${courseId}`;
        setAdminUnreadByThread((prev) => {
          if (!prev.has(key)) return prev;
          const copy = new Map(prev);
          copy.delete(key);
          return copy;
        });
      }

      try {
        await supabase.rpc('mark_course_messages_read', {
          p_student_id: studentId,
          p_course_id: courseId,
        });
      } catch {
        // Silencioso caso a RPC ainda não exista no banco
      }
    },
    [user, allowAdminMessages],
  );

  const studentUnreadTotal = useMemo(() => {
    let sum = 0;
    for (const c of studentUnreadByCourse.values()) sum += c;
    return sum;
  }, [studentUnreadByCourse]);

  const firstUnreadCourseId = useMemo(() => {
    for (const [cid, count] of studentUnreadByCourse.entries()) {
      if (count > 0) return cid;
    }
    return null;
  }, [studentUnreadByCourse]);

  const adminUnreadThreadsCount = adminUnreadByThread.size;

  return (
    <ChatNotificationsContext.Provider
      value={{
        studentUnreadTotal,
        studentUnreadByCourse,
        firstUnreadCourseId,
        adminUnreadThreadsCount,
        adminUnreadByThread,
        markThreadAsRead,
        refreshNotifications,
      }}
    >
      {children}
    </ChatNotificationsContext.Provider>
  );
}

export function useChatNotifications() {
  const ctx = useContext(ChatNotificationsContext);
  if (!ctx) throw new Error('useChatNotifications deve ser usado dentro de ChatNotificationsProvider');
  return ctx;
}
