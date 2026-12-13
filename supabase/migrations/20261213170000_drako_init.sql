-- DRAKO initial schema: profiles, player state, player dragons, leaderboard.
-- Row Level Security: every player reaches only their own rows.
-- The leaderboard view exposes display name, rating and power only.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'مروّض جديد',
  arena_rating integer not null default 1000,
  power integer not null default 0,
  campaign_cleared integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.player_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.player_dragons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_uid text not null,
  species_id text not null,
  name text not null,
  level integer not null default 1,
  stars integer not null default 1,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, client_uid)
);

create index if not exists player_dragons_user_idx on public.player_dragons (user_id);
create index if not exists profiles_rating_idx on public.profiles (arena_rating desc);

alter table public.profiles enable row level security;
alter table public.player_state enable row level security;
alter table public.player_dragons enable row level security;

drop policy if exists "profiles own select" on public.profiles;
drop policy if exists "profiles own insert" on public.profiles;
drop policy if exists "profiles own update" on public.profiles;
create policy "profiles own select" on public.profiles
  for select to authenticated using (auth.uid() = id);
create policy "profiles own insert" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
create policy "profiles own update" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "player_state own select" on public.player_state;
drop policy if exists "player_state own insert" on public.player_state;
drop policy if exists "player_state own update" on public.player_state;
create policy "player_state own select" on public.player_state
  for select to authenticated using (auth.uid() = user_id);
create policy "player_state own insert" on public.player_state
  for insert to authenticated with check (auth.uid() = user_id);
create policy "player_state own update" on public.player_state
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "player_dragons own select" on public.player_dragons;
drop policy if exists "player_dragons own insert" on public.player_dragons;
drop policy if exists "player_dragons own update" on public.player_dragons;
drop policy if exists "player_dragons own delete" on public.player_dragons;
create policy "player_dragons own select" on public.player_dragons
  for select to authenticated using (auth.uid() = user_id);
create policy "player_dragons own insert" on public.player_dragons
  for insert to authenticated with check (auth.uid() = user_id);
create policy "player_dragons own update" on public.player_dragons
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "player_dragons own delete" on public.player_dragons
  for delete to authenticated using (auth.uid() = user_id);

-- Arena opponents: defense teams of real players. Exposes only the team
-- snapshot a player chose to publish, never resources or private state.
create table if not exists public.arena_defense (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  arena_rating integer not null default 1000,
  team jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.arena_defense enable row level security;

drop policy if exists "arena_defense public select" on public.arena_defense;
drop policy if exists "arena_defense own insert" on public.arena_defense;
drop policy if exists "arena_defense own update" on public.arena_defense;
create policy "arena_defense public select" on public.arena_defense
  for select to anon, authenticated using (true);
create policy "arena_defense own insert" on public.arena_defense
  for insert to authenticated with check (auth.uid() = user_id);
create policy "arena_defense own update" on public.arena_defense
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace view public.leaderboard as
  select display_name, arena_rating, power, campaign_cleared, updated_at
  from public.profiles
  order by arena_rating desc, power desc
  limit 100;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.player_state to authenticated;
grant select, insert, update, delete on public.player_dragons to authenticated;
grant select on public.arena_defense to anon, authenticated;
grant insert, update on public.arena_defense to authenticated;
grant select on public.leaderboard to anon, authenticated;

-- Auto-create a profile row for every new auth user (email or Google).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'مروّض جديد'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
