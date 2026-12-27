-- =====================================================================
-- Seed Oficial — Curso de Informática
-- Instituição: Assembleia de Deus — Emas - PB
-- Arquivo idempotente: pode ser executado múltiplas vezes sem duplicar
-- cursos, módulos ou aulas.
-- Pré-requisito: ter executado supabase/schema.sql antes.
-- =====================================================================
-- Dados oficiais do curso (conforme docs/curso_de_informatica.md):
--   Título:      Curso de Informática
--   Subtítulo:   Aprenda, conecte-se e prepare-se para o futuro!
--   Descrição:   Capacitação para a comunidade com aulas práticas.
--   Instrutor:   Edinaldo Rodrigues
--   Local:       Templo Central da Assembleia de Deus — Emas - PB
--   Capa 16:9:   /assets/banner-informatica-16x9.jpg
--   Flyer 9:16:  /assets/flyer-informatica-9x16.jpg
--   Visível:     is_hidden = false
-- =====================================================================

do $$
declare
  v_course_id uuid;
  v_module_id uuid;
begin
  -- 1. Garante o cadastro oficial do Curso de Informática sem duplicar
  select id
    into v_course_id
    from public.courses
   where title = 'Curso de Informática'
   order by created_at asc
   limit 1;

  if v_course_id is null then
    insert into public.courses (
      title,
      description,
      instructor_name,
      thumbnail_url,
      is_hidden
    )
    values (
      'Curso de Informática',
      'Capacitação para a comunidade com aulas práticas.',
      'Edinaldo Rodrigues',
      '/assets/banner-informatica-16x9.jpg',
      false
    )
    returning id into v_course_id;
  else
    update public.courses
       set description     = 'Capacitação para a comunidade com aulas práticas.',
           instructor_name = 'Edinaldo Rodrigues',
           thumbnail_url   = '/assets/banner-informatica-16x9.jpg',
           is_hidden       = false
     where id = v_course_id;
  end if;

  -- 2. Estrutura inicial enxuta de Módulo (cria apenas se o curso ainda não tiver módulos,
  --    preservando edições futuras feitas pelo Admin em /admin/cursos/:courseId)
  select id
    into v_module_id
    from public.modules
   where course_id = v_course_id
   order by order_index asc, created_at asc
   limit 1;

  if v_module_id is null then
    insert into public.modules (
      course_id,
      title,
      description,
      order_index,
      is_hidden
    )
    values (
      v_course_id,
      'Módulo 01 — Boas-vindas e Introdução à Informática',
      'Apresentação do Curso de Informática com o instrutor Edinaldo Rodrigues, funcionamento da plataforma e primeiros passos práticos.',
      0,
      false
    )
    returning id into v_module_id;
  end if;

  -- 3. Aulas iniciais placeholder (editáveis em /admin/cursos/:courseId):
  --    - Aula 01: apresentação liberada imediatamente (release_mode = 'unlocked')
  --    - Aula 02: exemplo bloqueada manualmente (release_mode = 'locked')
  if not exists (
    select 1
      from public.lessons
     where module_id = v_module_id
       and (order_index = 0 or title = 'Aula 01 — Boas-vindas e Apresentação do Curso')
  ) then
    insert into public.lessons (
      module_id,
      title,
      description,
      video_embed_url,
      material_url,
      duration_seconds,
      start_seconds,
      end_seconds,
      order_index,
      release_mode,
      release_at
    )
    values (
      v_module_id,
      'Aula 01 — Boas-vindas e Apresentação do Curso',
      'Boas-vindas ao Curso de Informática da Assembleia de Deus — Emas - PB com o instrutor Edinaldo Rodrigues. Nesta aula inicial você conhece a proposta de capacitação prática, o funcionamento dos módulos e como acompanhar sua evolução. (Edite o link de incorporação, duração e recorte no painel Admin).',
      null, -- Cole o link embed/YouTube em /admin/cursos/:courseId
      null, -- Link opcional de apostila/material complementar
      300,  -- Duração padrão (5 min) — ajustável no Admin
      null, -- start_seconds (opcional para recorte de trecho)
      null, -- end_seconds   (opcional para recorte de trecho)
      0,
      'unlocked',
      null
    );
  end if;

  if not exists (
    select 1
      from public.lessons
     where module_id = v_module_id
       and (order_index = 1 or title = 'Aula 02 — Conhecendo o Computador na Prática')
  ) then
    insert into public.lessons (
      module_id,
      title,
      description,
      video_embed_url,
      material_url,
      duration_seconds,
      start_seconds,
      end_seconds,
      order_index,
      release_mode,
      release_at
    )
    values (
      v_module_id,
      'Aula 02 — Conhecendo o Computador na Prática',
      'Aula de exemplo cadastrada como bloqueada para demonstração do controle manual ou programado pelo administrador. Edite título, vídeo, duração, intervalo (start_seconds / end_seconds) e modo de liberação em /admin/cursos/:courseId.',
      null,
      null,
      600,  -- Duração exemplo (10 min) — ajustável no Admin
      null,
      null,
      1,
      'locked',
      null
    );
  end if;
end;
$$;
