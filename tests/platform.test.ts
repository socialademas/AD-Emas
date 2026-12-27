import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Shim mínimo de ambiente browser para rodar os módulos de negócio e banco local em Node
const memoryStore = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => memoryStore.get(k) ?? null,
    setItem: (k: string, v: string) => memoryStore.set(k, String(v)),
    removeItem: (k: string) => memoryStore.delete(k),
    clear: () => memoryStore.clear(),
  },
  configurable: true,
});
Object.defineProperty(globalThis, 'window', {
  value: { location: { origin: 'https://socialademas.github.io' } },
  configurable: true,
});

import {
  assetUrl,
  computerKnowledgeLabel,
  educationLevelLabel,
  formatSeconds,
  initials,
  isoDateToBr,
  isUuid,
  isValidPhone,
  maskBirthDate,
  maskPhone,
  normalizeCourseGoal,
  parseTimeInput,
  validateBirthDate,
  whatsappLink,
} from '../src/lib/format.ts';
import { hasClip, isReleased, lessonStatus, percent, requiredSeconds, usefulDuration } from '../src/lib/progress.ts';
import { parseVideoUrl } from '../src/lib/video.ts';
import { localSupabaseClient, resetLocalDatabase } from '../src/lib/localSupabase.ts';

describe('Formatação, Máscaras, Data de Nascimento, Labels, UUID e Resolução de Assets', () => {
  it('aplica máscara BR de telefone/WhatsApp e valida dígitos', () => {
    assert.equal(maskPhone('83999991234'), '(83) 99999-1234');
    assert.equal(maskPhone('8333334444'), '(83) 3333-4444');
    assert.equal(isValidPhone('(83) 99999-1234'), true);
    assert.equal(isValidPhone('(83) 9999'), false);
    assert.equal(whatsappLink('(83) 99999-1234'), 'https://wa.me/5583999991234');
  });

  it('aplica máscara DD/MM/AAAA, valida data de nascimento e converte ISO sem desvio de fuso', () => {
    assert.equal(maskBirthDate('15081995'), '15/08/1995');
    assert.equal(isoDateToBr('1995-08-15'), '15/08/1995');
    assert.equal(isoDateToBr(null), '');

    assert.deepEqual(validateBirthDate('15/08/1995'), { iso: '1995-08-15', error: null });
    assert.deepEqual(validateBirthDate('29/02/2000'), { iso: '2000-02-29', error: null }); // bissexto válido

    assert.notEqual(validateBirthDate('').error, null);
    assert.notEqual(validateBirthDate('29/02/2001').error, null); // não bissexto
    assert.notEqual(validateBirthDate('31/04/1998').error, null); // abril tem 30 dias
    assert.notEqual(validateBirthDate('01/01/1919').error, null); // abaixo do ano mínimo 1920
    assert.notEqual(validateBirthDate('01/01/2999').error, null); // futuro

    assert.equal(educationLevelLabel('medio'), 'Médio');
    assert.equal(educationLevelLabel('superior'), 'Superior');
    assert.equal(computerKnowledgeLabel('basico'), 'Básico');
    assert.equal(computerKnowledgeLabel('intermediario'), 'Intermediário');

    // Objetivo com o curso (opcional): apara, converte vazio em null e limita a 300 caracteres
    assert.equal(normalizeCourseGoal(''), null);
    assert.equal(normalizeCourseGoal('   '), null);
    assert.equal(normalizeCourseGoal(undefined), null);
    assert.equal(normalizeCourseGoal('  Conseguir um emprego  '), 'Conseguir um emprego');
    assert.equal(normalizeCourseGoal('a'.repeat(400))?.length, 300);
  });

  it('formata e converte segundos e iniciais corretamente', () => {
    assert.equal(formatSeconds(125), '2:05');
    assert.equal(formatSeconds(3725), '1:02:05');
    assert.equal(parseTimeInput('2:05'), 125);
    assert.equal(initials('Edinaldo'), 'E');
    assert.equal(initials('Edinaldo Rodrigues'), 'ER');
    assert.equal(initials('João da Silva'), 'JS');
  });

  it('valida UUIDs e resolve caminhos de assets para raiz (/) e GitHub Pages (/AD-Emas/)', () => {
    assert.equal(isUuid('11111111-1111-4111-8111-111111111111'), true);
    assert.equal(isUuid('curso-invalido'), false);
    assert.equal(isUuid(null), false);

    assert.equal(assetUrl('/assets/banner-informatica-16x9.jpg', '/'), '/assets/banner-informatica-16x9.jpg');
    assert.equal(
      assetUrl('/assets/banner-informatica-16x9.jpg', '/AD-Emas/'),
      '/AD-Emas/assets/banner-informatica-16x9.jpg',
    );
    assert.equal(assetUrl('https://cdn.exemplo.com/capa.jpg', '/AD-Emas/'), 'https://cdn.exemplo.com/capa.jpg');
  });
});

describe('Regra dos 50%, Recorte de Intervalo e Estados de Aula', () => {
  it('calcula tempo útil com e sem recorte [start_seconds, end_seconds]', () => {
    const full = { duration_seconds: 600, start_seconds: null, end_seconds: null };
    assert.equal(hasClip(full), false);
    assert.equal(usefulDuration(full), 600);
    assert.equal(requiredSeconds(usefulDuration(full)), 300);

    const clipped = { duration_seconds: 600, start_seconds: 10, end_seconds: 30 };
    assert.equal(hasClip(clipped), true);
    assert.equal(usefulDuration(clipped), 20);
    assert.equal(requiredSeconds(usefulDuration(clipped)), 10);
  });

  it('diferencia aulas Assistidas, Disponíveis e Bloqueadas/Agendadas', () => {
    const futureIso = new Date(Date.now() + 86400_000).toISOString();
    const pastIso = new Date(Date.now() - 86400_000).toISOString();

    assert.equal(isReleased('locked', null), false);
    assert.equal(isReleased('unlocked', null), true);
    assert.equal(isReleased('scheduled', futureIso), false);
    assert.equal(isReleased('scheduled', pastIso), true);

    assert.equal(lessonStatus({ release_mode: 'locked', release_at: null }, undefined), 'locked');
    assert.equal(lessonStatus({ release_mode: 'unlocked', release_at: null }, undefined), 'available');
    assert.equal(
      lessonStatus(
        { release_mode: 'locked', release_at: null },
        { id: '1', user_id: 'u', lesson_id: 'l', watched_seconds: 30, completed: true, completed_at: pastIso },
      ),
      'completed',
    );
    assert.equal(percent(1, 3), 33);
  });
});

describe('Parser de URLs de Vídeo (YouTube, Vimeo, MP4 e Google Drive)', () => {
  it('identifica YouTube watch, youtu.be, iframe colado, Vimeo, Drive e MP4 nativo', () => {
    assert.deepEqual(parseVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), {
      kind: 'youtube',
      id: 'dQw4w9WgXcQ',
    });
    assert.deepEqual(parseVideoUrl('https://youtu.be/dQw4w9WgXcQ'), {
      kind: 'youtube',
      id: 'dQw4w9WgXcQ',
    });
    assert.deepEqual(parseVideoUrl('<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>'), {
      kind: 'youtube',
      id: 'dQw4w9WgXcQ',
    });
    assert.deepEqual(parseVideoUrl('https://vimeo.com/123456789'), {
      kind: 'vimeo',
      id: '123456789',
      hash: undefined,
    });
    assert.deepEqual(parseVideoUrl('https://drive.google.com/file/d/ABC123XYZ/view'), {
      kind: 'iframe',
      src: 'https://drive.google.com/file/d/ABC123XYZ/preview',
    });
    assert.deepEqual(parseVideoUrl('https://cdn.exemplo.com/aula01.mp4'), {
      kind: 'native',
      src: 'https://cdn.exemplo.com/aula01.mp4',
    });
  });
});

describe('Fluxos E2E de Segurança, RLS, Progresso, Cascata e Exclusão de Conta', () => {
  beforeEach(() => {
    memoryStore.clear();
    resetLocalDatabase();
  });

  it('visitante deslogado vê cursos/módulos públicos sem expor aulas ou links de vídeo', async () => {
    const { data: courses } = await localSupabaseClient.from('courses').select('*');
    assert.equal((courses as unknown[]).length, 1);

    const { data: lessons } = await localSupabaseClient.from('lessons').select('*');
    assert.equal((lessons as unknown[]).length, 0, 'Visitante não deve ler linhas de lessons');

    const courseId = (courses as { id: string }[])[0].id;
    const { data: counts } = await localSupabaseClient.rpc('get_public_module_lesson_counts', {
      p_course_id: courseId,
    });
    assert.equal(Array.isArray(counts) && counts.length === 2, true);
  });

  it('bloqueia elevação de role e is_church_member por aluno, captura novos campos de perfil, valida regra dos 50% e permite excluir própria conta', async () => {
    const courseId = '11111111-1111-4111-8111-111111111111';
    const signUpRes = await localSupabaseClient.auth.signUp({
      email: 'teste.e2e@ademas.com',
      password: '123456',
      options: {
        data: {
          full_name: '[TESTE] Aluno E2E',
          phone: '(83) 98888-7777',
          birth_date: '1998-04-15',
          education_level: 'medio',
          computer_knowledge_level: 'basico',
          course_goal: '  Usar no dia a dia e ajudar meus filhos na escola.  ',
          // Tentativa maliciosa de injetar is_church_member no payload de cadastro:
          is_church_member: true,
          preferred_course_id: courseId,
        },
      },
    });
    assert.equal(signUpRes.error, null);
    const studentId = signUpRes.data.user!.id;

    // Aluno lê o próprio perfil: vê os 3 novos campos públicos, mas NÃO recebe is_church_member
    const { data: ownProfile } = await localSupabaseClient
      .from('profiles')
      .select('*')
      .eq('id', studentId)
      .single();
    const own = ownProfile as Record<string, unknown>;
    assert.equal(own.birth_date, '1998-04-15');
    assert.equal(own.education_level, 'medio');
    assert.equal(own.computer_knowledge_level, 'basico');
    assert.equal(own.course_goal, 'Usar no dia a dia e ajudar meus filhos na escola.');
    assert.equal('is_church_member' in own, false, 'is_church_member não deve ser exposto ao aluno');

    // Aluno consegue atualizar os 3 campos públicos do próprio perfil
    const pubUpdate = await localSupabaseClient
      .from('profiles')
      .update({
        birth_date: '1997-10-20',
        education_level: 'superior',
        computer_knowledge_level: 'intermediario',
        course_goal: 'Conseguir um emprego.',
      })
      .eq('id', studentId);
    assert.equal(pubUpdate.error, null);

    // Objetivo acima de 300 caracteres é rejeitado (CHECK constraint)
    const tooLong = await localSupabaseClient
      .from('profiles')
      .update({ course_goal: 'x'.repeat(301) })
      .eq('id', studentId);
    assert.notEqual(tooLong.error, null);

    // Tentativa de alterar is_church_member como aluno deve falhar
    const hackChurchRes = await localSupabaseClient
      .from('profiles')
      .update({ is_church_member: true })
      .eq('id', studentId);
    assert.notEqual(hackChurchRes.error, null, 'Aluno não pode alterar is_church_member');

    // Tentativa de alterar o próprio role para admin deve falhar
    const hackRes = await localSupabaseClient.from('profiles').update({ role: 'admin' }).eq('id', studentId);
    assert.notEqual(hackRes.error, null);

    // Admin verifica que is_church_member nasceu false (mesmo com spoofing no signUp), altera para true e matricula o aluno
    await localSupabaseClient.auth.signInWithPassword({ email: 'admin@ademas.com', password: 'admin123' });
    const { data: adminViewBefore } = await localSupabaseClient
      .from('profiles')
      .select('*')
      .eq('id', studentId)
      .single();
    assert.equal((adminViewBefore as Record<string, unknown>).is_church_member, false);

    const toggleMemberRes = await localSupabaseClient
      .from('profiles')
      .update({ is_church_member: true })
      .eq('id', studentId)
      .select()
      .single();
    assert.equal(toggleMemberRes.error, null);
    assert.equal((toggleMemberRes.data as Record<string, unknown>).is_church_member, true);

    const enrRes = await localSupabaseClient.from('enrollments').insert({ user_id: studentId, course_id: courseId });
    assert.equal(enrRes.error, null);

    // Volta para o aluno e testa regra dos 50% na Aula 02 (recorte 3s..11s => útil = 8s, mín. 50% = 4s)
    await localSupabaseClient.auth.signInWithPassword({ email: 'teste.e2e@ademas.com', password: '123456' });
    const clippedLessonId = '33333333-3333-4333-8333-333333333302';

    const premature = await localSupabaseClient
      .from('lesson_progress')
      .upsert(
        { user_id: studentId, lesson_id: clippedLessonId, watched_seconds: 2, completed: true },
        { onConflict: 'user_id,lesson_id' },
      );
    assert.notEqual(premature.error, null, 'Deve bloquear conclusão antes de 50%');

    const validDone = await localSupabaseClient
      .from('lesson_progress')
      .upsert(
        { user_id: studentId, lesson_id: clippedLessonId, watched_seconds: 4, completed: true },
        { onConflict: 'user_id,lesson_id' },
      );
    assert.equal(validDone.error, null, 'Deve permitir conclusão ao atingir 50%');

    // Aula bloqueada não pode ser lida diretamente
    const lockedLesson = await localSupabaseClient
      .from('lessons')
      .select('*')
      .eq('id', '33333333-3333-4333-8333-333333333303')
      .maybeSingle();
    assert.equal(lockedLesson.data, null);

    // Aluno exclui a própria conta e todos os dados em cascata
    const delOwn = await localSupabaseClient.rpc('delete_my_account');
    assert.equal(delOwn.error, null);

    // Não consegue mais fazer login
    const afterDel = await localSupabaseClient.auth.signInWithPassword({
      email: 'teste.e2e@ademas.com',
      password: '123456',
    });
    assert.notEqual(afterDel.error, null);
  });

  it('desativa/reativa conta de aluno e remove módulos/aulas em cascata ao excluir curso', async () => {
    await localSupabaseClient.auth.signInWithPassword({ email: 'admin@ademas.com', password: 'admin123' });

    const studentId = '00000000-0000-4000-8000-000000000002';
    await localSupabaseClient.rpc('admin_set_user_active', { p_user_id: studentId, p_active: false });

    const blockedLogin = await localSupabaseClient.auth.signInWithPassword({
      email: 'aluno@ademas.com',
      password: 'aluno123',
    });
    assert.notEqual(blockedLogin.error, null, 'Aluno desativado não deve autenticar');

    // Reativa e testa exclusão em cascata de curso temporário
    await localSupabaseClient.auth.signInWithPassword({ email: 'admin@ademas.com', password: 'admin123' });
    await localSupabaseClient.rpc('admin_set_user_active', { p_user_id: studentId, p_active: true });

    const { data: createdCourse } = await localSupabaseClient
      .from('courses')
      .insert({ title: '[TESTE] Curso Temp', is_hidden: true })
      .select()
      .single();
    const cid = (createdCourse as { id: string }).id;

    const { data: createdMod } = await localSupabaseClient
      .from('modules')
      .insert({ course_id: cid, title: 'Mod Temp', order_index: 0 })
      .select()
      .single();
    const mid = (createdMod as { id: string }).id;

    await localSupabaseClient.from('lessons').insert({
      module_id: mid,
      title: 'Aula Temp',
      duration_seconds: 60,
      release_mode: 'unlocked',
    });

    await localSupabaseClient.from('courses').delete().eq('id', cid);

    const { data: leftMods } = await localSupabaseClient.from('modules').select('*').eq('course_id', cid);
    assert.equal((leftMods as unknown[]).length, 0, 'Módulos devem ser removidos em cascata');
  });

  it('impede que o único administrador ativo exclua a própria conta', async () => {
    await localSupabaseClient.auth.signInWithPassword({ email: 'admin@ademas.com', password: 'admin123' });
    const res = await localSupabaseClient.rpc('delete_my_account');
    assert.notEqual(res.error, null);
  });

  it('fluxo completo de solicitação de inscrição: aluno solicita, RLS bloqueia auto-aprovação, admin recusa/reenvia e aprova com e-mail', async () => {
    const courseId = '11111111-1111-4111-8111-111111111111';

    // Novo aluno se cadastra
    const signUpRes = await localSupabaseClient.auth.signUp({
      email: 'solicitante@ademas.com',
      password: '123456',
      options: {
        data: {
          full_name: 'Carlos Solicitante',
          phone: '(83) 98888-1111',
          birth_date: '2000-01-10',
          education_level: 'medio',
          computer_knowledge_level: 'basico',
        },
      },
    });
    assert.equal(signUpRes.error, null);
    const studentId = signUpRes.data.user!.id;

    // Tentativa de auto-aprovação no INSERT deve falhar
    const cheatInsert = await localSupabaseClient
      .from('enrollments')
      .insert({ user_id: studentId, course_id: courseId, status: 'approved' });
    assert.notEqual(cheatInsert.error, null, 'Aluno não pode criar matrícula já aprovada');

    // Solicitação válida como pending
    const reqRes = await localSupabaseClient
      .from('enrollments')
      .insert({ user_id: studentId, course_id: courseId, status: 'pending' })
      .select()
      .single();
    assert.equal(reqRes.error, null);
    const enrollmentId = (reqRes.data as { id: string; status: string }).id;
    assert.equal((reqRes.data as { status: string }).status, 'pending');

    // Tentativa de alterar o próprio status para approved via UPDATE deve falhar
    const cheatUpdate = await localSupabaseClient
      .from('enrollments')
      .update({ status: 'approved' })
      .eq('id', enrollmentId);
    assert.notEqual(cheatUpdate.error, null, 'Aluno não pode alterar status da solicitação');

    // Enquanto pendente, aluno NÃO tem acesso às aulas do curso
    const pendingLessons = await localSupabaseClient.rpc('get_course_lessons', { p_course_id: courseId });
    assert.equal((pendingLessons.data as unknown[]).length, 0);

    // Admin recusa com motivo
    await localSupabaseClient.auth.signInWithPassword({ email: 'admin@ademas.com', password: 'admin123' });
    const rejectRes = await localSupabaseClient
      .from('enrollments')
      .update({
        status: 'rejected',
        reviewed_at: new Date().toISOString(),
        rejection_reason: 'Turma lotada no momento.',
      })
      .eq('id', enrollmentId);
    assert.equal(rejectRes.error, null);

    // Aluno reenvia solicitação recusada via RPC segura
    await localSupabaseClient.auth.signInWithPassword({ email: 'solicitante@ademas.com', password: '123456' });
    const resubmitRes = await localSupabaseClient.rpc('resubmit_enrollment_request', { p_course_id: courseId });
    assert.equal(resubmitRes.error, null);
    assert.equal((resubmitRes.data as { status: string; rejection_reason: string | null }).status, 'pending');
    assert.equal((resubmitRes.data as { rejection_reason: string | null }).rejection_reason, null);

    // Admin aprova e dispara Edge Function de e-mail
    await localSupabaseClient.auth.signInWithPassword({ email: 'admin@ademas.com', password: 'admin123' });
    const approveRes = await localSupabaseClient
      .from('enrollments')
      .update({
        status: 'approved',
        reviewed_at: new Date().toISOString(),
        rejection_reason: null,
      })
      .eq('id', enrollmentId);
    assert.equal(approveRes.error, null);

    const emailRes = await localSupabaseClient.functions.invoke('send-enrollment-email', {
      body: { enrollmentId },
    });
    assert.equal(emailRes.error, null);
    assert.equal((emailRes.data as { sent: boolean; recipient: string }).sent, true);
    assert.equal((emailRes.data as { recipient: string }).recipient, 'solicitante@ademas.com');

    // Agora aprovado, o aluno consegue acessar as aulas do curso
    await localSupabaseClient.auth.signInWithPassword({ email: 'solicitante@ademas.com', password: '123456' });
    const approvedLessons = await localSupabaseClient.rpc('get_course_lessons', { p_course_id: courseId });
    assert.equal((approvedLessons.data as unknown[]).length > 0, true);
  });

  it('sistema de provas por curso: anti-cola (gabarito oculto), correção no servidor e limite de tentativas', async () => {
    const examId = '55555555-5555-4555-8555-555555555501';

    // Aluno matriculado entra
    await localSupabaseClient.auth.signInWithPassword({ email: 'aluno@ademas.com', password: 'aluno123' });

    // Anti-cola: leitura direta de exam_questions não retorna nada para aluno
    const cheatRead = await localSupabaseClient.from('exam_questions').select('*').eq('exam_id', examId);
    assert.equal((cheatRead.data as unknown[]).length, 0, 'Aluno não deve ler exam_questions com gabarito');

    // Leitura segura via RPC sem correct_option_index
    const { data: qs, error: qErr } = await localSupabaseClient.rpc('get_course_exam_questions', { p_exam_id: examId });
    assert.equal(qErr, null);
    const list = qs as Record<string, unknown>[];
    assert.equal(list.length, 2);
    assert.equal('correct_option_index' in list[0], false, 'Gabarito não deve ser exposto na RPC');

    // Tentativa 1: responde errado (0/2 = 0%, reprovado)
    const failRes = await localSupabaseClient.rpc('submit_exam_attempt', {
      p_exam_id: examId,
      p_answers: { [String(list[0].id)]: 0, [String(list[1].id)]: 0 },
    });
    assert.equal(failRes.error, null);
    assert.equal((failRes.data as { score_percent: number; passed: boolean }).score_percent, 0);
    assert.equal((failRes.data as { passed: boolean }).passed, false);

    // Tentativa 2: acerta todas (2/2 = 100%, aprovado)
    const passRes = await localSupabaseClient.rpc('submit_exam_attempt', {
      p_exam_id: examId,
      p_answers: { [String(list[0].id)]: 1, [String(list[1].id)]: 2 },
    });
    assert.equal(passRes.error, null);
    assert.equal((passRes.data as { score_percent: number; passed: boolean }).score_percent, 100);
    assert.equal((passRes.data as { passed: boolean }).passed, true);
  });

  it('RBAC em 3 camadas (Super Admin, Admin, Editor) e isolamento de Logs de Atividade', async () => {
    const courseId = '11111111-1111-4111-8111-111111111111';
    const studentId = '00000000-0000-4000-8000-000000000002';

    // 1. EDITOR: gerencia conteúdo de cursos, mas NÃO acessa Alunos Inscritos, Provas nem Logs
    await localSupabaseClient.auth.signInWithPassword({ email: 'editor@ademas.com', password: 'editor123' });

    const editorCreateCourse = await localSupabaseClient
      .from('courses')
      .insert({ title: '[TESTE] Curso Editor', is_hidden: true })
      .select()
      .single();
    assert.equal(editorCreateCourse.error, null, 'Editor deve poder criar curso');

    const editorLogs = await localSupabaseClient.from('activity_logs').select('*');
    assert.equal((editorLogs.data as unknown[]).length, 0, 'Editor não pode ver logs');

    const editorExams = await localSupabaseClient.from('course_exams').select('*');
    assert.equal((editorExams.data as unknown[]).length, 0, 'Editor não pode acessar provas');

    const editorCreateExam = await localSupabaseClient
      .from('course_exams')
      .insert({ course_id: (editorCreateCourse.data as { id: string }).id, title: 'Prova indevida' });
    assert.notEqual(editorCreateExam.error, null, 'Editor não pode criar prova');

    const editorEnrollments = await localSupabaseClient.from('enrollments').select('*');
    assert.equal((editorEnrollments.data as unknown[]).length, 0, 'Editor não pode ver matrículas de alunos');

    // 2. ADMIN: acesso completo (alunos, provas, cursos), EXCETO Logs e promoção para super_admin
    await localSupabaseClient.auth.signInWithPassword({ email: 'gerente@ademas.com', password: 'admin123' });

    const adminExams = await localSupabaseClient.from('course_exams').select('*');
    assert.equal((adminExams.data as unknown[]).length > 0, true, 'Admin pode gerenciar provas');

    const adminLogs = await localSupabaseClient.from('activity_logs').select('*');
    assert.equal((adminLogs.data as unknown[]).length, 0, 'Admin NÃO pode visualizar logs');

    const adminDeleteLogs = await localSupabaseClient.from('activity_logs').delete().lt('created_at', '2999-01-01');
    assert.notEqual(adminDeleteLogs.error, null, 'Admin NÃO pode apagar logs');

    const adminPromoteSuper = await localSupabaseClient
      .from('profiles')
      .update({ role: 'super_admin' })
      .eq('id', studentId);
    assert.notEqual(adminPromoteSuper.error, null, 'Admin não pode promover para Super Admin');

    const adminPromoteEditor = await localSupabaseClient
      .from('profiles')
      .update({ role: 'editor' })
      .eq('id', studentId);
    assert.equal(adminPromoteEditor.error, null, 'Admin pode promover aluno para Editor');

    // 3. SUPER ADMIN: acesso irrestrito, incluindo leitura e gestão de Logs
    await localSupabaseClient.auth.signInWithPassword({ email: 'admin@ademas.com', password: 'admin123' });

    const superLogs = await localSupabaseClient.from('activity_logs').select('*');
    const logRows = superLogs.data as { action: string; entity_label: string }[];
    assert.equal(logRows.length >= 2, true, 'Super Admin visualiza os logs registrados');
    assert.equal(
      logRows.some((l) => l.action === 'course.insert' && l.entity_label === '[TESTE] Curso Editor'),
      true,
      'Log de criação de curso pelo Editor foi registrado',
    );
    assert.equal(
      logRows.some((l) => l.action === 'user.role_change'),
      true,
      'Log de alteração de privilégio foi registrado',
    );
    void courseId;
  });
});
