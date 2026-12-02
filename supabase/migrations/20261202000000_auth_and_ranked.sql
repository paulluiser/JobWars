create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 24),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.story_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  version integer not null check (version = 1),
  progress jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.pvp_ratings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mmr integer not null default 1000 check (mmr >= 0),
  peak integer not null default 1000 check (peak >= mmr),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  draws integer not null default 0 check (draws >= 0)
);

create table public.pvp_matches (
  id uuid primary key,
  mode text not null check (mode in ('classic1', 'gacha1', 'classic2', 'gacha2')),
  winner smallint not null check (winner in (-1, 0, 1)),
  tick integer not null check (tick >= 0),
  hash text not null,
  created_at timestamptz not null default now()
);

create table public.pvp_match_participants (
  match_id uuid not null references public.pvp_matches(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  seat smallint not null check (seat in (0, 1)),
  before_mmr integer not null,
  after_mmr integer not null,
  opponent_mmr integer not null,
  result char(1) not null check (result in ('W', 'L', 'D')),
  created_at timestamptz not null default now(),
  primary key (match_id, user_id),
  unique (match_id, seat)
);
create index pvp_participants_user_history on public.pvp_match_participants(user_id, match_id);

alter table public.profiles enable row level security;
alter table public.story_saves enable row level security;
alter table public.pvp_ratings enable row level security;
alter table public.pvp_matches enable row level security;
alter table public.pvp_match_participants enable row level security;

create policy own_profile_read on public.profiles for select to authenticated using (user_id = auth.uid());
create policy own_profile_update on public.profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_save on public.story_saves for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_rating_read on public.pvp_ratings for select to authenticated using (user_id = auth.uid());
create policy own_match_read on public.pvp_matches for select to authenticated using (
  exists (select 1 from public.pvp_match_participants p where p.match_id = id and p.user_id = auth.uid())
);
create policy own_participant_read on public.pvp_match_participants for select to authenticated using (user_id = auth.uid());

revoke all on public.profiles, public.story_saves, public.pvp_ratings, public.pvp_matches, public.pvp_match_participants from anon, authenticated;
grant select on public.profiles, public.pvp_ratings, public.pvp_matches, public.pvp_match_participants to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select, insert, update on public.story_saves to authenticated;

create function public.create_player_rows() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(user_id) values (new.id);
  insert into public.pvp_ratings(user_id) values (new.id);
  return new;
end;
$$;
create trigger player_rows after insert on auth.users for each row execute function public.create_player_rows();
revoke all on function public.create_player_rows() from public, anon, authenticated;
insert into public.profiles(user_id) select id from auth.users on conflict do nothing;
insert into public.pvp_ratings(user_id) select id from auth.users on conflict do nothing;

create function public.touch_player_row() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger touch_profile before update on public.profiles for each row execute function public.touch_player_row();
create trigger touch_story_save before update on public.story_saves for each row execute function public.touch_player_row();
revoke all on function public.touch_player_row() from public, anon, authenticated;

create function public.settle_ranked_match(
  p_id uuid, p_mode text, p_user_0 uuid, p_user_1 uuid, p_winner smallint, p_tick integer, p_hash text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  a public.pvp_ratings%rowtype;
  b public.pvp_ratings%rowtype;
  a_after integer;
  b_after integer;
  a_score numeric;
  b_score numeric;
  old_match public.pvp_matches%rowtype;
  existing jsonb;
begin
  if p_user_0 is null or p_user_1 is null or p_user_0 = p_user_1 or
     p_mode not in ('classic1', 'gacha1', 'classic2', 'gacha2') or
     p_winner not in (-1, 0, 1) or p_tick < 0 or length(p_hash) > 32 then
    raise exception 'Invalid ranked result';
  end if;

  insert into public.pvp_matches(id, mode, winner, tick, hash)
    values (p_id, p_mode, p_winner, p_tick, p_hash) on conflict (id) do nothing;
  if not found then
    select * into old_match from public.pvp_matches where id = p_id;
    if old_match.mode <> p_mode or old_match.winner <> p_winner or old_match.tick <> p_tick or old_match.hash <> p_hash or
      not exists (select 1 from public.pvp_match_participants where match_id = p_id and user_id = p_user_0 and seat = 0) or
      not exists (select 1 from public.pvp_match_participants where match_id = p_id and user_id = p_user_1 and seat = 1) then
      raise exception 'Match ID reused with different result';
    end if;
    select jsonb_agg(jsonb_build_object('before', before_mmr, 'after', after_mmr) order by seat)
      into existing from public.pvp_match_participants where match_id = p_id;
    return existing;
  end if;

  perform 1 from public.pvp_ratings where user_id in (p_user_0, p_user_1) order by user_id for update;
  select * into strict a from public.pvp_ratings where user_id = p_user_0;
  select * into strict b from public.pvp_ratings where user_id = p_user_1;
  a_score := case p_winner when 0 then 1 when 1 then 0 else 0.5 end;
  b_score := 1 - a_score;
  a_after := greatest(0, a.mmr + round((case when a.wins + a.losses + a.draws < 10 then 48 when a.mmr >= 1500 then 24 else 32 end) *
    (a_score - 1 / (1 + power(10::numeric, (b.mmr - a.mmr)::numeric / 400))))::integer);
  b_after := greatest(0, b.mmr + round((case when b.wins + b.losses + b.draws < 10 then 48 when b.mmr >= 1500 then 24 else 32 end) *
    (b_score - 1 / (1 + power(10::numeric, (a.mmr - b.mmr)::numeric / 400))))::integer);

  update public.pvp_ratings set mmr = a_after, peak = greatest(peak, a_after),
    wins = wins + (a_score = 1)::integer, losses = losses + (a_score = 0)::integer, draws = draws + (a_score = 0.5)::integer
    where user_id = p_user_0;
  update public.pvp_ratings set mmr = b_after, peak = greatest(peak, b_after),
    wins = wins + (b_score = 1)::integer, losses = losses + (b_score = 0)::integer, draws = draws + (b_score = 0.5)::integer
    where user_id = p_user_1;
  insert into public.pvp_match_participants(match_id, user_id, seat, before_mmr, after_mmr, opponent_mmr, result)
    values (p_id, p_user_0, 0, a.mmr, a_after, b.mmr, case when a_score = 1 then 'W' when a_score = 0 then 'L' else 'D' end),
           (p_id, p_user_1, 1, b.mmr, b_after, a.mmr, case when b_score = 1 then 'W' when b_score = 0 then 'L' else 'D' end);
  return jsonb_build_array(jsonb_build_object('before', a.mmr, 'after', a_after), jsonb_build_object('before', b.mmr, 'after', b_after));
end;
$$;
revoke all on function public.settle_ranked_match(uuid, text, uuid, uuid, smallint, integer, text) from public, anon, authenticated;
grant execute on function public.settle_ranked_match(uuid, text, uuid, uuid, smallint, integer, text) to service_role;
