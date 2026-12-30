import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Download,
  Filter,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { ActivityLog } from '../../types/database';
import { roleBadgeClass, roleLabel } from '../../lib/permissions';
import { logActivity } from '../../lib/activityLog';
import { formatDateTime } from '../../lib/format';
import { Alert, EmptyState, PageLoader, useConfirm, useToast } from '../../components/ui';

const ACTION_LABELS: Record<string, { label: string; tone: string }> = {
  'course.insert': { label: 'Curso criado', tone: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  'course.update': { label: 'Curso editado', tone: 'bg-sky-500/15 text-sky-300 ring-sky-500/30' },
  'course.delete': { label: 'Curso excluído', tone: 'bg-red-500/15 text-red-300 ring-red-500/30' },
  'module.insert': { label: 'Módulo criado', tone: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  'module.update': { label: 'Módulo editado', tone: 'bg-sky-500/15 text-sky-300 ring-sky-500/30' },
  'module.delete': { label: 'Módulo excluído', tone: 'bg-red-500/15 text-red-300 ring-red-500/30' },
  'lesson.insert': { label: 'Aula criada', tone: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  'lesson.update': { label: 'Aula editada', tone: 'bg-sky-500/15 text-sky-300 ring-sky-500/30' },
  'lesson.delete': { label: 'Aula excluída', tone: 'bg-red-500/15 text-red-300 ring-red-500/30' },
  'attendance.update': { label: 'Presença atualizada', tone: 'bg-amber-500/15 text-amber-200 ring-amber-400/35' },
  'message.reply': { label: 'Dúvida respondida', tone: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  'enrollment.request': { label: 'Inscrição solicitada', tone: 'bg-amber-500/15 text-amber-200 ring-amber-400/35' },
  'enrollment.resubmit': { label: 'Solicitação reenviada', tone: 'bg-amber-500/15 text-amber-200 ring-amber-400/35' },
  'enrollment.approve': { label: 'Inscrição aprovada', tone: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  'enrollment.reject': { label: 'Inscrição recusada', tone: 'bg-red-500/15 text-red-300 ring-red-500/30' },
  'enrollment.delete': { label: 'Matrícula removida', tone: 'bg-red-500/15 text-red-300 ring-red-500/30' },
  'enrollment.modality_change': { label: 'Modalidade alterada', tone: 'bg-violet-500/15 text-violet-200 ring-violet-400/35' },
  'enrollment.email_sent': { label: 'E-mail de aprovação enviado', tone: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  'enrollment.email_failed': { label: 'Falha no envio de e-mail', tone: 'bg-amber-500/15 text-amber-200 ring-amber-400/35' },
  'exam.insert': { label: 'Prova criada', tone: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  'exam.update': { label: 'Prova atualizada', tone: 'bg-sky-500/15 text-sky-300 ring-sky-500/30' },
  'exam.delete': { label: 'Prova excluída', tone: 'bg-red-500/15 text-red-300 ring-red-500/30' },
  'user.role_change': { label: 'Privilégio alterado', tone: 'bg-purple-500/20 text-purple-200 ring-purple-400/40' },
  'user.activate': { label: 'Conta reativada', tone: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  'user.deactivate': { label: 'Conta desativada', tone: 'bg-red-500/15 text-red-300 ring-red-500/30' },
  'user.church_member_toggle': { label: 'Membro da igreja alterado', tone: 'bg-sky-500/15 text-sky-300 ring-sky-500/30' },
  'logs.prune': { label: 'Logs antigos limpos', tone: 'bg-purple-500/20 text-purple-200 ring-purple-400/40' },
  'report.export': { label: 'Relatório exportado', tone: 'bg-sky-500/15 text-sky-300 ring-sky-500/30' },
};

const ENTITY_OPTIONS = [
  { value: 'all', label: 'Todas as categorias' },
  { value: 'courses', label: 'Cursos' },
  { value: 'modules', label: 'Módulos' },
  { value: 'lessons', label: 'Aulas' },
  { value: 'enrollments', label: 'Matrículas / Solicitações' },
  { value: 'course_exams', label: 'Provas' },
  { value: 'profiles', label: 'Usuários / Privilégios' },
  { value: 'system', label: 'Sistema / E-mail' },
];

function summarizeDetails(details: Record<string, unknown>): string {
  const entries = Object.entries(details ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (entries.length === 0) return '—';
  return entries
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' · ');
}

export default function AdminLogsPage() {
  const toast = useToast();
  const confirm = useConfirm();

  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pruning, setPruning] = useState(false);

  const [query, setQuery] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');

  const load = useCallback(async () => {
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300);

      if (err) {
        if (err.code === '42P01') {
          setError(
            'A tabela de logs ainda não existe no banco de dados. Execute supabase/migrations/20261227_rbac_and_activity_logs.sql no Supabase SQL Editor.',
          );
          return;
        }
        throw err;
      }
      setLogs((data ?? []) as ActivityLog[]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((l) => {
      if (entityFilter !== 'all' && l.entity_type !== entityFilter) return false;
      if (roleFilter !== 'all' && l.actor_role !== roleFilter) return false;
      if (!q) return true;
      const actionMeta = ACTION_LABELS[l.action]?.label ?? l.action;
      return (
        (l.actor_name ?? '').toLowerCase().includes(q) ||
        (l.actor_email ?? '').toLowerCase().includes(q) ||
        (l.entity_label ?? '').toLowerCase().includes(q) ||
        actionMeta.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q)
      );
    });
  }, [logs, query, entityFilter, roleFilter]);

  const exportCsv = () => {
    const header = ['Data/Hora', 'Ator', 'E-mail', 'Privilégio', 'Ação', 'Categoria', 'Alvo', 'Detalhes'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((l) =>
      [
        formatDateTime(l.created_at),
        l.actor_name ?? 'Sistema',
        l.actor_email ?? '',
        roleLabel(l.actor_role),
        ACTION_LABELS[l.action]?.label ?? l.action,
        l.entity_type,
        l.entity_label ?? l.entity_id ?? '',
        summarizeDetails(l.details),
      ]
        .map(esc)
        .join(','),
    );
    const csv = '\uFEFF' + [header.map(esc).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logs-ad-emas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('success', `${filtered.length} registro(s) exportado(s) em CSV.`);
  };

  const pruneOldLogs = async () => {
    const ok = await confirm({
      title: 'Limpar logs com mais de 30 dias',
      message: 'Deseja remover permanentemente os registros de atividade com mais de 30 dias?',
      confirmLabel: 'Limpar logs antigos',
      danger: true,
    });
    if (!ok) return;
    setPruning(true);
    const cutoff = new Date(Date.now() - 30 * 86400_000).toISOString();
    const { error: delErr } = await supabase.from('activity_logs').delete().lt('created_at', cutoff);
    setPruning(false);
    if (delErr) return toast('error', delErr.message);
    await logActivity({
      action: 'logs.prune',
      entityType: 'system',
      entityLabel: 'Limpeza > 30 dias',
      details: { cutoff },
    });
    toast('success', 'Logs com mais de 30 dias removidos.');
    await load();
  };

  if (loading) return <PageLoader />;

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-purple-300">
            <ShieldAlert className="h-3.5 w-3.5" /> Exclusivo Super Admin
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Logs de Atividade</h1>
          <p className="mt-1 text-sm text-slate-400">
            Registro automático de auditoria de cursos, módulos, aulas, provas, matrículas e privilégios ({logs.length}{' '}
            registros recentes).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary btn-sm" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Atualizar
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={filtered.length === 0}
            onClick={exportCsv}
          >
            <Download className="h-4 w-4" /> Exportar CSV
          </button>
          <button
            type="button"
            className="btn-danger btn-sm"
            disabled={pruning || logs.length === 0}
            onClick={() => void pruneOldLogs()}
          >
            <Trash2 className="h-4 w-4" /> Limpar &gt; 30 dias
          </button>
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      {/* Filtros */}
      <div className="card grid gap-3 p-4 md:grid-cols-[1fr_230px_200px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-10"
            placeholder="Buscar por usuário, ação ou item..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="relative">
          <Filter className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <select
            className="input pl-10"
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            aria-label="Filtrar por categoria"
          >
            {ENTITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <select
          className="input"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filtrar por nível do usuário"
        >
          <option value="all">Todos os privilégios</option>
          <option value="super_admin">Super Admin</option>
          <option value="admin">Administrador</option>
          <option value="editor">Editor</option>
          <option value="student">Aluno</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>
          Encontrados:{' '}
          <strong className="text-sm font-bold tabular-nums text-sky-300">{filtered.length}</strong>{' '}
          de <strong className="tabular-nums text-slate-200">{logs.length}</strong> registro(s)
        </span>
        {(query.trim() || entityFilter !== 'all' || roleFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setEntityFilter('all');
              setRoleFilter('all');
            }}
            className="font-semibold text-sky-300 hover:underline"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<Activity className="h-7 w-7" />} title="Nenhum registro encontrado">
          As atividades realizadas na plataforma aparecerão aqui automaticamente.
        </EmptyState>
      ) : (
        <>
          {/* Mobile: Cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((l) => {
              const meta = ACTION_LABELS[l.action] ?? {
                label: l.action,
                tone: 'bg-white/10 text-slate-200 ring-white/15',
              };
              return (
                <div key={l.id} className="card space-y-2 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`badge ring-1 ${meta.tone}`}>{meta.label}</span>
                    <span className="text-slate-400">{formatDateTime(l.created_at)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-white">{l.actor_name || 'Sistema'}</span>
                    <span className={`badge ${roleBadgeClass(l.actor_role)}`}>{roleLabel(l.actor_role)}</span>
                  </div>
                  {l.entity_label && (
                    <p className="text-slate-200">
                      <span className="text-slate-400">Alvo: </span>
                      {l.entity_label}
                    </p>
                  )}
                  <p className="break-words text-slate-400">{summarizeDetails(l.details)}</p>
                </div>
              );
            })}
          </div>

          {/* Desktop: Tabela */}
          <div className="card hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-navy-950/60 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Data / Hora</th>
                    <th className="px-4 py-3">Usuário</th>
                    <th className="px-4 py-3">Ação</th>
                    <th className="px-4 py-3">Item afetado</th>
                    <th className="px-4 py-3">Detalhes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-xs">
                  {filtered.map((l) => {
                    const meta = ACTION_LABELS[l.action] ?? {
                      label: l.action,
                      tone: 'bg-white/10 text-slate-200 ring-white/15',
                    };
                    return (
                      <tr key={l.id} className="align-top hover:bg-white/[0.02]">
                        <td className="whitespace-nowrap px-4 py-3 text-slate-300">{formatDateTime(l.created_at)}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-white">{l.actor_name || 'Sistema'}</span>
                            <span className={`badge ${roleBadgeClass(l.actor_role)}`}>{roleLabel(l.actor_role)}</span>
                          </div>
                          {l.actor_email && <div className="mt-0.5 text-slate-400">{l.actor_email}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`badge ring-1 ${meta.tone}`}>{meta.label}</span>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-200">
                          {l.entity_label || l.entity_id || '—'}
                          <div className="mt-0.5 text-[11px] text-slate-500">{l.entity_type}</div>
                        </td>
                        <td className="max-w-[280px] break-words px-4 py-3 text-slate-400">
                          {summarizeDetails(l.details)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
