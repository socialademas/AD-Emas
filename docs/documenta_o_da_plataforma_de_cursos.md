# Plataforma de Cursos — Assembleia de Deus (Emas - PB)

Documentação oficial de especificação da plataforma institucional de cursos e do primeiro curso (**Curso de Informática**).

---

## 1. Visão Geral e Stack Tecnológica

* **Instituição:** Assembleia de Deus — Emas - PB (plataforma institucional preparada para abrigar múltiplos cursos futuros).
* **Modelo:** Plataforma gratuita e enxuta (sem gateway de pagamento), com liberação manual ou programada feita pelo administrador.
* **Front-end:** React + Vite (`localhost:5173`) + Tailwind CSS.
* **Back-end:** Supabase (Auth, PostgreSQL e Row Level Security - RLS).
* **Hospedagem de vídeos:** Links de incorporação (embed), como YouTube Não Listado, Vimeo, etc.
* **Deploy sugerido:** Vercel ou Netlify.
* **Perfis de acesso (`role`):**
  * `student` (aluno)
  * `admin` (administrador)

---

## 2. Identidade Visual Institucional (Fixa na Plataforma)

* **Logo e nome:** Símbolo circular branco + texto **Assembleia de Deus — Emas - PB** no cabeçalho (topbar), nas telas de `/login` e `/cadastro` e no favicon do navegador.
* **Paleta de cores:**
  * **Azul-marinho escuro:** Fundo principal e áreas institucionais.
  * **Branco:** Títulos e textos de destaque.
  * **Azul médio / ciano:** Botões, barras de evolução e detalhes gráficos/tecnológicos.
* **Rodapé institucional:**
  * Nome da igreja e endereço (*Templo Central da Assembleia de Deus, Emas - PB*).
  * Versículo tema: *"Tudo o que fizerem, façam de todo o coração, como para o Senhor."* — Colossenses 3:23.

---

## 3. Primeiro Curso: Curso de Informática

* **Título:** Curso de Informática
* **Subtítulo / Slogan:** *Aprenda, conecte-se e prepare-se para o futuro!*
* **Proposta / Descrição:** Capacitação para a comunidade com aulas práticas.
* **Instrutor:** Ednaldo
* **Local:** Templo Central da Assembleia de Deus (Emas - PB)
* **Capa (`thumbnail_url`):** Arte horizontal (`16:9`) com fundo azul-marinho e elementos gráficos de tecnologia.
* **Avisos temporários/editáveis na Home:** *"Inscrições em breve"* e *"Vagas limitadas!"* (mantidos fora da estrutura fixa para fácil alteração quando as turmas abrirem).
* **Arte vertical (`9:16` com foto do instrutor):** Guardada para divulgação (Instagram/WhatsApp) ou seção *"Sobre o instrutor"* na Home Page.

---

## 4. Mapa de Rotas

```text
/                                              → Home Page pública (apresentação + botões "Inscreva-se" e "Acessar Área do Aluno")
/login                                         → Tela de Login
/cadastro                                      → Tela de Cadastro de conta
/recuperar-senha                               → Esqueci minha senha

/app                                           → Meus Cursos (barra % por curso)
/app/curso/:courseId                           → Visão do Curso (barra % geral + módulos com barra % cada)
/app/curso/:courseId/modulo/:moduleId          → Página do Módulo (barra % do módulo + lista de aulas)
/app/curso/:courseId/modulo/:moduleId/aula/:id → Player da Aula + menu lateral com status das aulas
/app/perfil                                    → Dados do aluno (nome, e-mail, telefone, senha)

/admin                                         → Painel geral do Admin (Gerenciador)
/admin/cursos                                  → Gerenciamento de Cursos (CRUD)
/admin/cursos/:courseId                        → Abas: Conteúdo (Módulos/Aulas) e Alunos Inscritos no Curso
/admin/alunos                                  → Gerenciamento de Alunos Geral
```

---

## 5. Home Page (`/`)

* **Banner principal:** Arte horizontal (`16:9`) do curso com título (*Curso de Informática*), subtítulo (*Aprenda, conecte-se e prepare-se para o futuro!*) e selos de apoio (*Capacitação para a Comunidade* e *Aulas Práticas*).
* **Botões de ação:**
  * **"Inscreva-se"** → direciona para `/cadastro`.
  * **"Acessar Área do Aluno"** → direciona para `/login` (ou direto para `/app`, se já estiver autenticado).
* **Card rápido de informações:** Instrutor (*Ednaldo*) e local (*Templo Central da Assembleia de Deus, Emas - PB*).

---

## 6. Área do Aluno (`/app`)

* **Dados do aluno (Cadastro e Perfil):**
  * Nome completo
  * E-mail
  * Senha
  * Telefone / WhatsApp
* **Fluxo de navegação:** **Meus Cursos → Curso → Módulos → Aulas**.
* **Estados das aulas na lista e no player:**
  * **Assistidas (`✓`):** Marcadas como concluídas (abrem normalmente para revisão).
  * **Disponíveis (`▶`):** Liberadas manualmente pelo admin ou já passadas da data programada (`release_at`), abertas para reprodução.
  * **Bloqueadas (`🔒`):** Ainda não liberadas manualmente ou agendadas para data futura.
* **Recorte e trava de intervalo no player:**
  * Quando configurados `start_seconds` e `end_seconds`, o vídeo inicia no segundo definido e trava para impedir que o aluno avance ou volte fora desse intervalo.
* **Regra de conclusão (50%):**
  * O botão **"Concluir aula"** só aparece após o aluno assistir **pelo menos 50% do tempo total útil** da aula:
    * Com recorte: `(end_seconds - start_seconds) * 0.5`
    * Sem recorte: `duration_seconds * 0.5`
* **Barras de evolução (`%`):**
  * Barra de progresso do **curso** (em *Meus Cursos* e no topo da página do curso).
  * Barra de progresso de cada **módulo** (no card dentro do curso e em destaque na página do módulo).
* **Visão de Admin na Área do Aluno:**
  * Quando logado como `admin`, o usuário também enxerga cursos, módulos e aulas **ocultos/bloqueados/agendados** com badge visual de aviso e acesso normal para revisão.

---

## 7. Área do Admin / Gerenciador (`/admin`)

### 7.1. Gerenciamento de Cursos (`/admin/cursos` e `/admin/cursos/:courseId`)
* **CRUD de Cursos:** Criar, editar (título, descrição, capa, instrutor), ocultar/exibir e excluir cursos.
* **Aba Conteúdo (Lançamento de Módulos e Aulas):**
  * Criar, editar, reordenar e ocultar/exibir módulos.
  * Cadastro de aulas via **link de incorporação (embed)** com **preview do player** logo abaixo para teste antes de salvar.
  * Campos da aula: título, descrição, URL embed, duração total (`duration_seconds`), intervalo opcional (`start_seconds` e `end_seconds`) e material complementar (`material_url`).
  * **Controle de liberação em 3 modos (`release_mode`):**
    * `locked` — Bloqueada (manual)
    * `unlocked` — Liberada (imediata)
    * `scheduled` — Programada (data e hora via `release_at`)
* **Aba Alunos Inscritos no Curso:**
  * Lista apenas os alunos matriculados naquele curso (nome, e-mail, telefone e `%` de evolução).
  * Ações: matricular/remover aluno do curso e visualizar/ajustar aulas concluídas.

### 7.2. Gerenciamento de Alunos Geral (`/admin/alunos`)
* Visão única de toda a base de alunos cadastrados (nome, e-mail, telefone/WhatsApp, data de cadastro e cursos em que está inscrito).
* Busca e filtros por nome, e-mail, telefone, curso ou alunos sem matrícula.
* Ações: visualizar progresso em cada curso, matricular/desmatricular em qualquer curso, editar dados básicos, alterar papel (`student` / `admin`) ou desativar/excluir conta.

---

## 8. Estrutura do Banco de Dados (Supabase / PostgreSQL)

| Tabela | Colunas Principais |
| :--- | :--- |
| **`profiles`** | `id` (FK `auth.users`), `full_name`, `email`, `phone`, `role` (`'student'` \| `'admin'`), `created_at` |
| **`courses`** | `id`, `title`, `description`, `instructor_name`, `thumbnail_url`, `is_hidden` |
| **`enrollments`** | `user_id` (FK), `course_id` (FK), `created_at` |
| **`modules`** | `id`, `course_id` (FK), `title`, `description`, `order_index`, `is_hidden` |
| **`lessons`** | `id`, `module_id` (FK), `title`, `description`, `video_embed_url`, `material_url`, `duration_seconds`, `start_seconds`, `end_seconds`, `order_index`, `release_mode` (`'locked'` \| `'unlocked'` \| `'scheduled'`), `release_at` |
| **`lesson_progress`** | `user_id` (FK), `lesson_id` (FK), `watched_seconds`, `completed`, `completed_at` |

---

## 9. Próximos Passos Sugeridos

1. Gerar e executar o script SQL completo no Supabase (tabelas, triggers de criação de perfil e políticas RLS para `student` e `admin`).
2. Criar a estrutura de pastas, rotas protegidas e tema visual (Tailwind CSS) no projeto React + Vite.
3. Implementar a Home Page, autenticação e o player com trava de intervalo e regra dos 50%.