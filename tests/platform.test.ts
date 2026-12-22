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
  formatSeconds,
  initials,
  isUuid,
  isValidPhone,
  maskPhone,
  parseTimeInput,
  whatsappLink,
} from '../src/lib/format.ts';
import { hasClip, isReleased, lessonStatus, percent, requiredSeconds, usefulDuration } from '../src/lib/progress.ts';
import { parseVideoUrl } from '../src/lib/video.ts';
import { localSupabaseClient, resetLocalDatabase } from '../src/lib/localSupabase.ts';

describe('Formatação, Máscaras, UUID e Resolução de Assets', () => {
  it('aplica máscara BR de telefone/WhatsApp e valida dígitos', () => {
    assert.equal(maskPhone('83999991234'), '(83) 99999-1234');
    assert.equal(maskPhone('8333334444'), '(83) 3333-4444');
    assert.equal(isValidPhone('(83) 99999-1234'), true);
    assert.equal(isValidPhone('(83) 9999'), false);
    assert.equal(whatsappLink('(83) 99999-1234'), 'https://wa.me/5583999991234');
  });

  it('formata e converte segundos e iniciais corretamente', () => {
    assert.equal(formatSeconds(125), '2:05');
    assert.equal(formatSeconds(3725), '1:02:05');
    assert.equal(parseTimeInput('2:05'), 125);
    assert.equal(initials('Ednaldo'), 'E');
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

  it('bloqueia elevação de role por aluno, valida regra dos 50% e permite excluir própria conta', async () => {
    const courseId = '11111111-1111-4111-8111-111111111111';
    const signUpRes = await localSupabaseClient.auth.signUp({
      email: 'teste.e2e@ademas.com',
      password: '123456',
      options: { data: { full_name: '[TESTE] Aluno E2E', phone: '(83) 98888-7777', preferred_course_id: courseId } },
    });
    assert.equal(signUpRes.error, null);
    const studentId = signUpRes.data.user!.id;

    // Tentativa de alterar o próprio role para admin deve falhar
    const hackRes = await localSupabaseClient.from('profiles').update({ role: 'admin' }).eq('id', studentId);
    assert.notEqual(hackRes.error, null);

    // Admin matricula o aluno
    await localSupabaseClient.auth.signInWithPassword({ email: 'admin@ademas.com', password: 'admin123' });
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
});
