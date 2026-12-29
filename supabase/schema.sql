-- Run this file once in Supabase SQL Editor.

do $$
begin
  create type public.user_role as enum ('admin', 'reception', 'doctor');
exception
  when duplicate_object then null;
end $$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role public.user_role not null default 'reception',
  created_at timestamptz not null default now()
);

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  age integer not null check (age between 1 and 120),
  address text not null,
  gender text not null check (gender in ('ذكر', 'أنثى')),
  complaint text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index patients_created_at_idx on public.patients (created_at desc);
create table public.follow_up_sessions (id uuid primary key default gen_random_uuid(), patient_id uuid not null references public.patients(id) on delete cascade, session_number integer not null, created_at timestamptz not null default now());
create table if not exists public.nutrition_visits (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  age integer not null,
  weight numeric not null,
  height numeric not null,
  waist numeric not null,
  chest numeric not null,
  thigh numeric not null,
  goal text not null,
  notes text,
  created_at timestamptz not null default now()
);
alter table public.nutrition_visits add column if not exists address text;
create index if not exists nutrition_visits_phone_idx on public.nutrition_visits (phone, created_at desc);
alter table public.nutrition_visits enable row level security;
drop policy if exists "authenticated users can manage nutrition visits" on public.nutrition_visits;
create policy "authenticated users can manage nutrition visits" on public.nutrition_visits for all to authenticated using (true) with check (true);
alter table public.follow_up_sessions enable row level security;
create policy "authenticated users can manage follow ups" on public.follow_up_sessions for all to authenticated using (true) with check (true);
create index profiles_role_idx on public.profiles (role);

-- إعدادات عدد السراير والكراسي في صفحة المتابعة
create table if not exists public.center_seats (
  key text primary key,
  total integer not null default 1 check (total >= 1)
);
alter table public.center_seats enable row level security;
drop policy if exists "authenticated users can manage center seats" on public.center_seats;
create policy "authenticated users can manage center seats"
  on public.center_seats for all to authenticated
  using (true) with check (true);
insert into public.center_seats (key, total) values
  ('bed-women', 5), ('bed-men', 4), ('chair-women', 2), ('chair-men', 2)
on conflict (key) do nothing;

alter table public.profiles enable row level security;
alter table public.patients enable row level security;

create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'full_name',
    coalesce(new.raw_user_meta_data ->> 'role', 'reception')::public.user_role
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create policy "authenticated users can view profiles"
  on public.profiles for select
  to authenticated
  using (true);

create policy "admins can update profiles"
  on public.profiles for update
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "admins can delete profiles" on public.profiles;
create policy "admins can delete profiles" on public.profiles for delete to authenticated using (public.current_user_role() = 'admin');

create policy "authenticated users can view patients"
  on public.patients for select
  to authenticated
  using (true);

create policy "reception and admins can create patients"
  on public.patients for insert
  to authenticated
  with check (public.current_user_role() in ('admin', 'reception'));

create policy "admins can update patients"
  on public.patients for update
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- After creating the first user in Authentication, promote it once:
-- update public.profiles set role = 'admin' where email = 'admin@admin.com';

-- Run this separately if the patients table already exists:
alter table public.patients add column if not exists doctor_name text;
alter table public.follow_up_sessions add column if not exists doctor_name text;
alter table public.patients add column if not exists nursing_name text;
alter table public.patients add column if not exists sessions_count integer;
alter table public.patients add column if not exists electrical_stimulation text;
alter table public.follow_up_sessions add column if not exists total_sessions integer;
alter table public.follow_up_sessions add column if not exists diagnosis_note text;
alter table public.patients add column if not exists attachment_url text;
alter table public.profiles add column if not exists is_follow_up boolean not null default true;
alter table public.patients add column if not exists reports text;
drop policy if exists "doctors can update session count" on public.patients;
create policy "doctors can update session count"
  on public.patients for update to authenticated
  using (public.current_user_role() in ('admin', 'doctor'))
  with check (public.current_user_role() in ('admin', 'doctor'));
alter table public.patients add column if not exists attachment_url text;
alter table public.profiles add column if not exists is_follow_up boolean not null default true;

insert into storage.buckets (id, name, public) values ('patient-files', 'patient-files', true) on conflict (id) do nothing;
drop policy if exists "authenticated can upload patient files" on storage.objects;
create policy "authenticated can upload patient files" on storage.objects for insert to authenticated with check (bucket_id = 'patient-files');
drop policy if exists "public can read patient files" on storage.objects;
create policy "public can read patient files" on storage.objects for select to public using (bucket_id = 'patient-files');
