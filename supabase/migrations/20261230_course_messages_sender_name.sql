-- =====================================================================
-- Salva automaticamente o nome real de quem enviou cada mensagem no chat
-- =====================================================================

alter table public.course_messages
  add column if not exists sender_name text;

-- Preenche mensagens antigas com o nome do perfil correspondente
update public.course_messages cm
set sender_name = nullif(trim(p.full_name), '')
from public.profiles p
where p.id = cm.sender_id
  and (cm.sender_name is null or trim(cm.sender_name) = '');

-- Trigger para preencher sender_name automaticamente em cada nova mensagem
create or replace function public.set_course_message_sender_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  if new.sender_name is null or trim(new.sender_name) = '' then
    select nullif(trim(full_name), '') into v_name
    from public.profiles
    where id = new.sender_id;

    new.sender_name := v_name;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_course_messages_sender_name on public.course_messages;
create trigger trg_course_messages_sender_name
  before insert on public.course_messages
  for each row
  execute function public.set_course_message_sender_name();
