import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Eye, EyeOff, GraduationCap, Layers, Pencil, Plus, Settings2, Trash2, Users } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { canManageCourseStudents } from '../../lib/permissions';
import type { Course, CourseEnrollmentStatus } from '../../types/database';
import { COURSE_ENROLLMENT_STATUS_OPTIONS } from '../../types/database';
import { CourseStatusBadge, HiddenBadge } from '../../components/Badges';
import { Alert, EmptyState, Modal, PageLoader, Spinner, Toggle, useConfirm, useToast } from '../../components/ui';
import { assetUrl } from '../../lib/format';

interface CourseWithCounts extends Course {
  modulesCount: number;
  enrollmentsCount: number;
}

interface CourseForm {
  id?: string;
  title: string;
  description: string;
  instructor_name: string;
  thumbnail_url: string;
  enrollment_status: CourseEnrollmentStatus;
  is_hidden: boolean;
}

const EMPTY_FORM: CourseForm = {
  title: '',
  description: '',
  instructor_name: '',
  thumbnail_url: '/assets/banner-informatica-16x9.jpg',
  enrollment_status: 'open',
  is_hidden: false,
};

export default function AdminCoursesPage() {
  const { role } = useAuth();
  const allowStudents = canManageCourseStudents(role);
  const toast = useToast();
  const confirm = useConfirm();

  const [courses, setCourses] = useState<CourseWithCounts[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<CourseForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [cRes, mRes, eRes] = await Promise.all([
        supabase.from('courses').select('*').order('created_at', { ascending: true }),
        supabase.from('modules').select('id, course_id'),
        allowStudents
          ? supabase.from('enrollments').select('id, course_id, status')
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (cRes.error) throw cRes.error;
      if (mRes.error) throw mRes.error;
      if (eRes.error) throw eRes.error;

      const modCounts = new Map<string, number>();
      for (const m of mRes.data ?? []) {
        modCounts.set(m.course_id, (modCounts.get(m.course_id) ?? 0) + 1);
      }
      const enrCounts = new Map<string, number>();
      for (const e of (eRes.data ?? []) as { id: string; course_id: string; status?: string }[]) {
        if ((e.status ?? 'approved') !== 'approved') continue;
        enrCounts.set(e.course_id, (enrCounts.get(e.course_id) ?? 0) + 1);
      }

      const list = ((cRes.data ?? []) as Course[]).map((c) => ({
        ...c,
        modulesCount: modCounts.get(c.id) ?? 0,
        enrollmentsCount: enrCounts.get(c.id) ?? 0,
      }));
      setCourses(list);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [allowStudents]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (c: Course) => {
    setForm({
      id: c.id,
      title: c.title,
      description: c.description ?? '',
      instructor_name: c.instructor_name ?? '',
      thumbnail_url: c.thumbnail_url ?? '',
      enrollment_status: c.enrollment_status ?? 'open',
      is_hidden: c.is_hidden,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast('error', 'Informe o título do curso.');
      return;
    }
    setSaving(true);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      instructor_name: form.instructor_name.trim() || null,
      thumbnail_url: form.thumbnail_url.trim() || null,
      enrollment_status: form.enrollment_status,
      is_hidden: form.is_hidden,
    };

    const { error: err } = form.id
      ? await supabase.from('courses').update(payload).eq('id', form.id)
      : await supabase.from('courses').insert(payload);

    setSaving(false);
    if (err) {
      toast('error', err.message);
      return;
    }
    toast('success', form.id ? 'Curso atualizado!' : 'Curso criado!');
    setModalOpen(false);
    await load();
  };

  const quickChangeStatus = async (c: Course, next: CourseEnrollmentStatus) => {
    setUpdatingStatusId(c.id);
    const { error: err } = await supabase
      .from('courses')
      .update({ enrollment_status: next })
      .eq('id', c.id);
    setUpdatingStatusId(null);
    if (err) {
      toast('error', err.message);
      return;
    }
    const label = COURSE_ENROLLMENT_STATUS_OPTIONS.find((o) => o.value === next)?.label ?? next;
    toast('success', `Status de "${c.title}" alterado para: ${label}.`);
    setCourses((prev) => prev.map((item) => (item.id === c.id ? { ...item, enrollment_status: next } : item)));
  };

  const toggleHidden = async (c: Course) => {
    const next = !c.is_hidden;
    const { error: err } = await supabase.from('courses').update({ is_hidden: next }).eq('id', c.id);
    if (err) {
      toast('error', err.message);
      return;
    }
    toast('success', next ? 'Curso ocultado para alunos.' : 'Curso visível para alunos.');
    await load();
  };

  const deleteCourse = async (c: CourseWithCounts) => {
    const ok = await confirm({
      title: 'Excluir curso',
      message: (
        <>
          Tem certeza que deseja excluir <strong>{c.title}</strong>? Todos os módulos ({c.modulesCount}), aulas, matrículas ({c.enrollmentsCount}) e
          registros de progresso deste curso serão removidos permanentemente.
        </>
      ),
      confirmLabel: 'Excluir permanentemente',
      danger: true,
    });
    if (!ok) return;
    const { error: err } = await supabase.from('courses').delete().eq('id', c.id);
    if (err) {
      toast('error', err.message);
      return;
    }
    toast('success', 'Curso excluído.');
    await load();
  };

  return (
    <div className="animate-fade-up">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Gerenciar Cursos</h1>
          <p className="mt-1 text-sm text-slate-400">Crie cursos, configure capa/instrutor e acesse módulos, aulas e matrículas.</p>
        </div>
        <button type="button" className="btn-primary" onClick={openCreate}>
          <Plus className="h-4 w-4" /> Novo Curso
        </button>
      </div>

      {error && <Alert className="mb-6">{error}</Alert>}

      {loading ? (
        <PageLoader />
      ) : courses.length === 0 ? (
        <EmptyState icon={<BookOpen className="h-7 w-7" />} title="Nenhum curso cadastrado">
          Clique em <strong>Novo Curso</strong> para cadastrar o primeiro curso da plataforma.
        </EmptyState>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {courses.map((c) => (
            <div key={c.id} className="card flex flex-col overflow-hidden">
              <div className="relative aspect-video bg-navy-950">
                {c.thumbnail_url ? (
                  <img src={assetUrl(c.thumbnail_url)} alt={c.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full place-items-center text-sky-400/40">
                    <BookOpen className="h-12 w-12" />
                  </div>
                )}
                <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                  <CourseStatusBadge status={c.enrollment_status} backdrop />
                  {c.is_hidden && <HiddenBadge />}
                </div>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h2 className="text-xl font-bold">{c.title}</h2>
                {c.instructor_name && (
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-400">
                    <GraduationCap className="h-4 w-4" /> Instrutor: {c.instructor_name}
                  </p>
                )}
                {c.description && <p className="mt-2 line-clamp-2 text-sm text-slate-300">{c.description}</p>}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-3 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-sky-400" /> {c.modulesCount} módulo(s)
                    </span>
                    {allowStudents && (
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-sky-400" /> {c.enrollmentsCount} aluno(s) inscrito(s)
                      </span>
                    )}
                  </div>
                  <select
                    aria-label={`Alterar status de inscrições de ${c.title}`}
                    className="rounded-lg border border-white/15 bg-navy-950/75 px-2.5 py-1 text-xs font-medium text-slate-200 outline-none focus:border-sky-400"
                    disabled={updatingStatusId === c.id}
                    value={c.enrollment_status ?? 'open'}
                    onChange={(e) => void quickChangeStatus(c, e.target.value as CourseEnrollmentStatus)}
                  >
                    {COURSE_ENROLLMENT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-white/10 pt-4 mt-5">
                  <Link to={`/admin/cursos/${c.id}`} className="btn-primary btn-sm flex-1">
                    <Settings2 className="h-4 w-4" /> Conteúdo e Alunos
                  </Link>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => openEdit(c)}
                    title="Editar curso"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Editar
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => void toggleHidden(c)}
                    aria-label={c.is_hidden ? `Exibir curso ${c.title}` : `Ocultar curso ${c.title}`}
                    title={c.is_hidden ? 'Exibir para alunos' : 'Ocultar para alunos'}
                  >
                    {c.is_hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    className="btn-danger btn-sm"
                    onClick={() => void deleteCourse(c)}
                    aria-label={`Excluir curso ${c.title}`}
                    title="Excluir curso"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Editar curso' : 'Novo curso'}
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="course-form" className="btn-primary" disabled={saving}>
              {saving && <Spinner className="h-4 w-4 text-current" />}
              Salvar curso
            </button>
          </>
        }
      >
        <form id="course-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="label" htmlFor="course-title">
              Título do curso *
            </label>
            <input
              id="course-title"
              className="input"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ex.: Curso de Informática"
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="course-description">
              Descrição
            </label>
            <textarea
              id="course-description"
              className="input min-h-[90px]"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Capacitação para a comunidade com aulas práticas."
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="course-instructor">
                Instrutor
              </label>
              <input
                id="course-instructor"
                className="input"
                value={form.instructor_name}
                onChange={(e) => setForm({ ...form, instructor_name: e.target.value })}
                placeholder="Ex.: Edinaldo Rodrigues"
              />
            </div>
            <div>
              <label className="label" htmlFor="course-thumbnail">
                URL da capa (16:9)
              </label>
              <input
                id="course-thumbnail"
                className="input"
                value={form.thumbnail_url}
                onChange={(e) => setForm({ ...form, thumbnail_url: e.target.value })}
                placeholder="/assets/banner-informatica-16x9.jpg"
              />
            </div>
          </div>
          {form.thumbnail_url.trim() && (
            <div className="overflow-hidden rounded-xl border border-white/10 bg-navy-950">
              <img
                src={assetUrl(form.thumbnail_url)}
                alt="Preview da capa"
                className="aspect-video max-h-44 w-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            </div>
          )}
          <div>
            <label className="label" htmlFor="course-enrollment-status">
              Status das inscrições
            </label>
            <select
              id="course-enrollment-status"
              className="input"
              value={form.enrollment_status}
              onChange={(e) => setForm({ ...form, enrollment_status: e.target.value as CourseEnrollmentStatus })}
            >
              {COURSE_ENROLLMENT_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="pt-1">
            <Toggle
              checked={form.is_hidden}
              onChange={(v) => setForm({ ...form, is_hidden: v })}
              label="Ocultar curso (não aparece para alunos matriculados)"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
