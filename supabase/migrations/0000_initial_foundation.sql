-- #0000 - Fundação independente do SITE IPCC
-- Execute em um projeto Supabase novo. Não reutiliza o banco criado pelo Lovable.

create extension if not exists pgcrypto;

create type public.app_role as enum (
  'visitor', 'member', 'pastor', 'elder', 'deacon', 'communication', 'admin',
  'ministry_leader', 'small_group_leader', 'mission_leader'
);
create type public.membership_status as enum ('visitor', 'membership_pending', 'member', 'inactive');
create type public.content_status as enum ('draft', 'published', 'archived');
create type public.request_status as enum ('pending', 'in_progress', 'completed', 'cancelled');
create type public.request_kind as enum (
  'general_contact', 'membership', 'pastoral_contact', 'pastoral_visit',
  'pastoral_appointment', 'diaconal', 'small_group', 'ministry', 'mission',
  'professional_service'
);

create table public.congregations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  address text,
  is_primary boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  congregation_id uuid references public.congregations(id) on delete set null,
  full_name text not null,
  email text not null,
  phone text,
  birth_date date,
  full_address text,
  marital_status text,
  has_children boolean,
  children_count integer check (children_count is null or children_count >= 0),
  avatar_path text,
  membership_status public.membership_status not null default 'visitor',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.app_role not null,
  scope_type text,
  scope_id uuid,
  active boolean not null default true,
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default now(),
  unique nulls not distinct (user_id, role, scope_type, scope_id)
);

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  kind text not null,
  title text not null,
  summary text,
  body text,
  status public.content_status not null default 'draft',
  visibility text not null default 'public' check (visibility in ('public', 'internal', 'sensitive')),
  author_id uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete restrict,
  kind public.request_kind not null,
  title text not null,
  description text not null,
  status public.request_status not null default 'pending',
  scope_type text,
  scope_id uuid,
  assigned_to uuid references public.profiles(id) on delete set null,
  cancelled_by uuid references public.profiles(id) on delete set null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.request_entries (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  entry_type text not null check (entry_type in ('message', 'internal_note', 'status_change', 'assignment')),
  body text not null,
  visible_to_requester boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text,
  target_path text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.has_role(required_role public.app_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = required_role and active
  );
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), 'Visitante'), coalesce(new.email, ''));
  insert into public.user_roles (user_id, role) values (new.id, 'visitor');
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.congregations enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.content_items enable row level security;
alter table public.requests enable row level security;
alter table public.request_entries enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

create policy "public reads active congregations" on public.congregations for select using (active);
create policy "public reads published public content" on public.content_items for select using (status = 'published' and visibility = 'public');
create policy "users read own profile" on public.profiles for select to authenticated using (id = auth.uid());
create policy "users update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "users read own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());
create policy "users create own requests" on public.requests for insert to authenticated with check (requester_id = auth.uid());
create policy "users read own requests" on public.requests for select to authenticated using (requester_id = auth.uid());
create policy "users read visible request entries" on public.request_entries for select to authenticated using (
  visible_to_requester and exists (
    select 1 from public.requests r where r.id = request_id and r.requester_id = auth.uid()
  )
);
create policy "users read own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "users update own notifications" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- O usuário edita somente campos cadastrais. Status, congregação e outros
-- campos institucionais não podem ser promovidos pelo cliente.
revoke update on public.profiles from authenticated;
grant update (full_name, phone, birth_date, full_address, marital_status, has_children, children_count, avatar_path)
on public.profiles to authenticated;

-- Permissões de liderança, escopos, dados sensíveis e auditoria serão abertas
-- apenas em migrações específicas, com testes de autorização por trilha.
