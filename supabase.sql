-- Livro Imersão — banco de dados (rode no Supabase: SQL Editor → New query → Run)

create table if not exists public.escritores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  rg text,
  cpf text not null unique,
  nascimento date not null,
  email text not null,
  endereco text not null,
  cep text not null,
  termo_aceito boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.devocionais (
  id uuid primary key default gen_random_uuid(),
  escritor_id uuid not null references public.escritores(id) on delete cascade,
  titulo text not null,
  referencia text not null,
  texto text not null,
  oracao text not null,
  status text not null default 'recebido' check (status in ('recebido','aprovado','revisar')),
  ordem int,
  created_at timestamptz not null default now()
);

-- Quem pode entrar no painel (cadastre aqui o usuário do organizador)
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Lista pública só com o nome (para o campo "Escritor" do formulário)
create or replace view public.escritores_publico as
  select id, nome from public.escritores;

alter table public.escritores enable row level security;
alter table public.devocionais enable row level security;
alter table public.admins enable row level security;

-- Escritores: qualquer pessoa se cadastra; só o organizador lê/edita/apaga
create policy "cadastro publico" on public.escritores for insert to anon, authenticated
  with check (termo_aceito = true);
create policy "admin le escritores" on public.escritores for select to authenticated using (public.is_admin());
create policy "admin edita escritores" on public.escritores for update to authenticated using (public.is_admin());
create policy "admin apaga escritores" on public.escritores for delete to authenticated using (public.is_admin());

-- Devocionais: qualquer pessoa envia; só o organizador lê/edita/apaga
create policy "envio publico" on public.devocionais for insert to anon, authenticated
  with check (status = 'recebido' and ordem is null);
create policy "admin le devocionais" on public.devocionais for select to authenticated using (public.is_admin());
create policy "admin edita devocionais" on public.devocionais for update to authenticated using (public.is_admin());
create policy "admin apaga devocionais" on public.devocionais for delete to authenticated using (public.is_admin());

create policy "admin ve admins" on public.admins for select to authenticated using (user_id = auth.uid());

grant usage on schema public to anon, authenticated;
grant insert on public.escritores, public.devocionais to anon, authenticated;
grant select, update, delete on public.escritores, public.devocionais to authenticated;
grant select on public.admins to authenticated;
grant select on public.escritores_publico to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- DEPOIS de criar o usuário do organizador em Authentication → Users,
-- troque o e-mail abaixo e rode esta linha:
-- insert into public.admins (user_id) select id from auth.users where email = 'email-do-organizador@exemplo.com';

-- Contador público de devocionais (só o total, sem conteúdo)
create or replace function public.total_devocionais() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.devocionais;
$$;
grant execute on function public.total_devocionais() to anon, authenticated;
