create extension if not exists pgcrypto;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id text primary key check (btrim(id) <> ''),
  display_name text not null default 'Toronto player' check (char_length(display_name) between 1 and 80),
  neighborhood text not null default 'Toronto' check (char_length(neighborhood) between 1 and 120),
  bio text not null default '' check (char_length(bio) <= 500),
  games_played integer not null default 0 check (games_played >= 0),
  games_hosted integer not null default 0 check (games_hosted >= 0),
  reliability_percent integer not null default 100 check (reliability_percent between 0 and 100),
  late_cancellations integer not null default 0 check (late_cancellations >= 0),
  no_shows integer not null default 0 check (no_shows >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  host_id text not null references public.profiles(id) on delete restrict,
  game text not null check (char_length(btrim(game)) between 1 and 120),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  image_key text not null default 'cascadia' check (char_length(image_key) <= 80),
  starts_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes >= 30),
  neighborhood text not null check (char_length(btrim(neighborhood)) between 1 and 120),
  venue_name text not null check (char_length(btrim(venue_name)) between 1 and 160),
  distance_km numeric(7, 2) not null default 0 check (distance_km >= 0),
  capacity integer not null check (capacity >= 2),
  confirmed_count integer not null default 1 check (confirmed_count >= 0 and confirmed_count <= capacity),
  admission_policy text not null check (admission_policy in ('instant', 'approval')),
  difficulty text not null default '' check (char_length(difficulty) <= 120),
  teaching_level text not null default '' check (char_length(teaching_level) <= 120),
  status text not null default 'open' check (status in ('open', 'cancelled', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Exact addresses are physically separated from the public event relation.
create table public.event_private_details (
  event_id uuid primary key references public.events(id) on delete cascade,
  exact_address text not null check (char_length(btrim(exact_address)) between 1 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  state text not null check (state in ('pending', 'confirmed', 'waitlisted', 'declined', 'left')),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  author_id text not null references public.profiles(id) on delete restrict,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  recorded_by text not null references public.profiles(id) on delete restrict,
  status text not null check (status in ('attended', 'late', 'no_show', 'excused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, user_id)
);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  author_id text not null references public.profiles(id) on delete cascade,
  subject_id text not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, author_id, subject_id),
  check (author_id <> subject_id)
);

create table public.blocks (
  blocker_id text not null references public.profiles(id) on delete cascade,
  blocked_id text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id text not null references public.profiles(id) on delete cascade,
  reported_user_id text references public.profiles(id) on delete set null,
  event_id uuid references public.events(id) on delete set null,
  category text not null check (char_length(btrim(category)) between 1 and 80),
  details text not null check (char_length(btrim(details)) between 1 and 4000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reported_user_id is not null or event_id is not null)
);

create table public.preferences (
  user_id text primary key references public.profiles(id) on delete cascade,
  radius_km integer not null default 5 check (radius_km between 1 and 50),
  push_reminders boolean not null default true,
  email_summaries boolean not null default false,
  reminder_minutes integer not null default 60 check (reminder_minutes between 1 and 10080),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id text not null unique references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'cancelled')),
  requested_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index events_open_starts_at_idx on public.events (starts_at) where status = 'open';
create index events_neighborhood_starts_at_idx on public.events (neighborhood, starts_at);
create index events_host_id_idx on public.events (host_id, starts_at desc);
create index memberships_user_state_idx on public.memberships (user_id, state, event_id);
create index memberships_event_state_idx on public.memberships (event_id, state);
create index messages_event_created_at_idx on public.messages (event_id, created_at, id);
create index attendance_user_status_idx on public.attendance (user_id, status);
create index feedback_subject_created_at_idx on public.feedback (subject_id, created_at desc);
create index blocks_blocked_id_idx on public.blocks (blocked_id);
create index reports_status_created_at_idx on public.reports (status, created_at);
create index reports_reported_user_id_idx on public.reports (reported_user_id) where reported_user_id is not null;
create index account_deletion_requests_status_requested_at_idx on public.account_deletion_requests (status, requested_at);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger events_set_updated_at
before update on public.events
for each row execute function public.set_updated_at();

create trigger event_private_details_set_updated_at
before update on public.event_private_details
for each row execute function public.set_updated_at();

create trigger memberships_set_updated_at
before update on public.memberships
for each row execute function public.set_updated_at();

create trigger attendance_set_updated_at
before update on public.attendance
for each row execute function public.set_updated_at();

create trigger feedback_set_updated_at
before update on public.feedback
for each row execute function public.set_updated_at();

create trigger reports_set_updated_at
before update on public.reports
for each row execute function public.set_updated_at();

create trigger preferences_set_updated_at
before update on public.preferences
for each row execute function public.set_updated_at();

create trigger account_deletion_requests_set_updated_at
before update on public.account_deletion_requests
for each row execute function public.set_updated_at();

create function public.can_discover_event(target_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.events event
    where event.id = target_event_id
      and (select auth.uid()) is not null
      and (
        event.host_id = (select auth.uid())::text
        or (
          not exists (
            select 1
            from public.blocks block
            where (block.blocker_id = (select auth.uid())::text and block.blocked_id = event.host_id)
               or (block.blocker_id = event.host_id and block.blocked_id = (select auth.uid())::text)
          )
          and not exists (
            select 1
            from public.memberships participant
            join public.blocks block
              on (block.blocker_id = (select auth.uid())::text and block.blocked_id = participant.user_id)
              or (block.blocker_id = participant.user_id and block.blocked_id = (select auth.uid())::text)
            where participant.event_id = event.id
              and participant.state = 'confirmed'
          )
        )
      )
  );
$$;

revoke all on function public.can_discover_event(uuid) from public;
revoke all on function public.can_discover_event(uuid) from anon, authenticated;

create function public.can_access_event(target_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.can_discover_event(target_event_id)
    and exists (
    select 1
    from public.events event
    left join public.memberships membership
      on membership.event_id = event.id
     and membership.user_id = (select auth.uid())::text
     and membership.state = 'confirmed'
    where event.id = target_event_id
      and (event.host_id = (select auth.uid())::text or membership.user_id is not null)
  );
$$;

revoke all on function public.can_access_event(uuid) from public;
revoke all on function public.can_access_event(uuid) from anon, authenticated;

create view public.public_events
with (security_invoker = true)
as
select
  event.id,
  event.host_id,
  event.game,
  event.title,
  event.description,
  event.image_key,
  event.starts_at,
  event.duration_minutes,
  event.neighborhood,
  event.venue_name,
  event.distance_km,
  event.capacity,
  event.confirmed_count,
  event.admission_policy,
  event.difficulty,
  event.teaching_level,
  event.status,
  profile.display_name as host_name,
  profile.games_hosted as host_games_hosted,
  profile.reliability_percent as host_reliability_percent
from public.events event
join public.profiles profile on profile.id = event.host_id
where event.status <> 'cancelled';

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.event_private_details enable row level security;
alter table public.memberships enable row level security;
alter table public.messages enable row level security;
alter table public.attendance enable row level security;
alter table public.feedback enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.preferences enable row level security;
alter table public.account_deletion_requests enable row level security;

create policy "authenticated users can read profiles"
on public.profiles for select
to authenticated
using (true);

create policy "authenticated users can discover unblocked events"
on public.events for select
to authenticated
using (status <> 'cancelled' and public.can_discover_event(id));

create policy "confirmed participants can read exact addresses"
on public.event_private_details for select
to authenticated
using (public.can_access_event(event_id));

create policy "members and hosts can read memberships"
on public.memberships for select
to authenticated
using (
  user_id = (select auth.uid())::text
  or exists (
    select 1
    from public.events event
    where event.id = memberships.event_id
      and event.host_id = (select auth.uid())::text
  )
);

create policy "confirmed participants can read messages"
on public.messages for select
to authenticated
using (public.can_access_event(event_id));

create policy "participants can read attendance"
on public.attendance for select
to authenticated
using (
  user_id = (select auth.uid())::text
  or exists (
    select 1
    from public.events event
    where event.id = attendance.event_id
      and event.host_id = (select auth.uid())::text
  )
);

create policy "users can read their blocks"
on public.blocks for select
to authenticated
using (blocker_id = (select auth.uid())::text);

create policy "users can read their preferences"
on public.preferences for select
to authenticated
using (user_id = (select auth.uid())::text);

create policy "users can read their deletion request"
on public.account_deletion_requests for select
to authenticated
using (user_id = (select auth.uid())::text);

revoke all on all tables in schema public from anon, authenticated;

-- Product data has no direct client grants. The mobile app uses Supabase for
-- authentication and sends product reads and writes through the Go API.