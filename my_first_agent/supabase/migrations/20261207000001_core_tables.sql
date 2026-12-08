-- ShiftMatch core tables (feature group 1).
-- Every table: row-level security on, nothing granted to visitors (anon),
-- and only the exact columns/actions the website needs granted to signed-in users.
-- The agent's Edge Function writes with the secret key, which bypasses these rules.

-- ---------- Advisors (roster) ----------
create table public.advisors (
  id            uuid primary key default gen_random_uuid(),
  first_name    text not null,
  last_name     text not null,
  email         text not null unique,
  team          text not null,
  is_lead       boolean not null default false,
  min_hours     numeric(4,1) not null check (min_hours >= 0),
  max_hours     numeric(4,1) not null check (max_hours > 0),
  active        boolean not null default true,
  user_id       uuid unique references auth.users(id) on delete set null,
  synthetic     boolean not null default true,
  created_at    timestamptz not null default now(),
  check (min_hours <= max_hours)
);
comment on table public.advisors is 'One row per Peer Advisor: name, Cal Poly email, team, weekly hour range, lead flag. Kept current by the Peer Advisor lead.';

-- Helper functions used by the security rules.
create or replace function public.current_advisor_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.advisors where user_id = auth.uid() and active
$$;

create or replace function public.is_lead() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_lead from public.advisors where user_id = auth.uid() and active), false)
$$;

revoke all on function public.current_advisor_id() from public, anon;
revoke all on function public.is_lead() from public, anon;
grant execute on function public.current_advisor_id() to authenticated;
grant execute on function public.is_lead() to authenticated;

-- ---------- Availability (one row per advisor x 30-minute block) ----------
create table public.availability (
  id           bigint generated always as identity primary key,
  advisor_id   uuid not null references public.advisors(id) on delete cascade,
  weekday      smallint not null check (weekday between 1 and 5),   -- 1 = Monday
  block_start  time not null,                                        -- 08:00, 08:30, ...
  status       text not null check (status in ('preferred', 'available', 'busy')),
  raw_cell     text,                                                  -- what the sheet said: '1', '', 'BUS 3438', 'work', 'STAFF'
  term         text not null,
  unique (advisor_id, term, weekday, block_start)
);
comment on table public.availability is 'One row per advisor per 30-minute availability block: preferred (1), available (blank), or busy (any text).';

-- ---------- Availability notes (free text + the AI's reading of it) ----------
create table public.availability_notes (
  advisor_id        uuid not null references public.advisors(id) on delete cascade,
  term              text not null,
  preferred_hours   text,                       -- raw text from the Preferred Hours row, e.g. '10-15'
  note              text,                       -- raw free-text note
  hard_blocks       jsonb not null default '[]',  -- e.g. [{"date":"2026-12-17","reason":"not available"}] or [{"weekday":5,"all_day":true}]
  soft_preferences  jsonb not null default '[]',  -- e.g. ["prefers not to close Thursday"]
  unclear           jsonb not null default '[]',  -- parts the AI could not read with confidence
  flagged           jsonb not null default '[]',  -- instruction-like text, never followed
  interpreted_at    timestamptz,
  interpreted_by    text,                         -- model id, or 'synthetic-seed'
  primary key (advisor_id, term)
);
comment on table public.availability_notes is 'One row per advisor per term: their free-text note and its reading (hard blocks, soft preferences, unclear, flagged).';

-- ---------- Shifts (the published weekly term schedule) ----------
create table public.shifts (
  id          bigint generated always as identity primary key,
  advisor_id  uuid not null references public.advisors(id) on delete restrict,
  term        text not null,
  weekday     smallint not null check (weekday between 1 and 5),
  start_time  time not null,
  end_time    time not null,
  check (start_time < end_time),
  check (end_time - start_time <= interval '8 hours')
);
comment on table public.shifts is 'One row per weekly shift in the published term schedule. The schedule stays the same all term; coverage never changes it.';

-- ---------- Team meetings ----------
create table public.team_meetings (
  id                  bigint generated always as identity primary key,
  team                text not null,
  term                text not null,
  weekday             smallint not null check (weekday between 1 and 5),
  start_time          time not null,
  end_time            time not null,
  cadence_weeks       smallint not null check (cadence_weeks between 1 and 3),  -- 1 weekly, 2 biweekly, 3 every third week
  first_meeting_date  date not null,
  check (start_time < end_time),
  unique (team, term)
);
comment on table public.team_meetings is 'One row per team: when it meets and how often. Members (advisors.team) are never asked to cover during a meeting week.';

-- ---------- Settings (switches and limits a lead can change, with a reason) ----------
create table public.settings (
  key         text primary key,
  label       text not null,
  kind        text not null check (kind in ('switch', 'number', 'date', 'text')),
  value       jsonb not null,
  reason      text not null,
  changed_by  text not null default 'builders',
  changed_at  timestamptz not null default now()
);
comment on table public.settings is 'One row per switch or limit. The agent reads it on every run, so a change needs no redeploy.';

-- ---------- Coverage requests (what happened, one row per request) ----------
create table public.coverage_requests (
  id                  uuid primary key default gen_random_uuid(),
  requester_id        uuid not null references public.advisors(id) on delete restrict,
  shift_date          date,
  start_time          time,
  end_time            time,
  reason              text check (char_length(reason) <= 500),
  status              text not null default 'submitted' check (status in
                        ('submitted', 'returned', 'needs_info', 'no_eligible', 'recommended',
                         'sent', 'cancelled', 'failed')),
  status_reason       text,
  recommendations     jsonb not null default '[]',   -- [{advisor_id, first_name, email, reason, rank}]
  eligible_count      int,
  excluded_counts     jsonb not null default '{}',   -- {"unavailable":7,"on_shift":3,"over_hours":1,"team_meeting":2}
  draft_subject       text,
  draft_body          text,
  flags               jsonb not null default '[]',
  looked_at           text[] not null default '{}',  -- what the agent checked: rules, history, lessons, skill files
  skill_used          text,
  model               text,
  ms                  int,
  input_tokens        int,
  output_tokens       int,
  covered_by          uuid references public.advisors(id),
  covered_none        boolean not null default false,
  covered_recorded_at timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
comment on table public.coverage_requests is 'One row per "I can''t work this shift" request: recommendations, reasons, what the agent checked, time and cost, and who covered.';

-- No two open requests for the same requester, date and start time.
create unique index coverage_requests_one_open
  on public.coverage_requests (requester_id, shift_date, start_time)
  where status in ('submitted', 'recommended', 'sent');

-- ---------- Coverage messages (one approved email per request) ----------
create table public.coverage_messages (
  id               uuid primary key default gen_random_uuid(),
  request_id       uuid not null unique references public.coverage_requests(id) on delete restrict,
  recipients       jsonb not null,          -- [{advisor_id, first_name, email}]
  subject          text not null,
  body             text not null,
  edited           boolean not null default false,
  approved_by      uuid not null references public.advisors(id),
  approved_at      timestamptz not null default now(),
  status           text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  gmail_message_id text,
  error            text,
  sent_at          timestamptz,
  check (jsonb_array_length(recipients) between 1 and 10)
);
comment on table public.coverage_messages is 'The one email ShiftMatch sends per coverage request, after the requester approves. The unique rule on request_id blocks a second send.';

-- ---------- Lessons (learned from trusted outcomes only) ----------
create table public.lessons (
  id            uuid primary key default gen_random_uuid(),
  lesson        text not null,
  topic         text not null,
  learned_from  uuid not null,              -- the record (request, draft, case) the lesson came from
  outcome       text not null check (outcome in ('requester_removed', 'lead_revised', 'lead_corrected', 'check_failed')),
  created_at    timestamptz not null default now(),
  active        boolean not null default true,
  expires_at    timestamptz not null default now() + interval '90 days',
  unique (learned_from, outcome)
);
comment on table public.lessons is 'One sentence the agent learned from a person''s decision. Adds caution only; a signed-in lead can switch any lesson off.';

-- ---------- Problem reports (blame-free) ----------
create table public.problem_reports (
  id           uuid primary key default gen_random_uuid(),
  record_type  text not null check (record_type in ('coverage_request', 'shift', 'other')),
  record_id    text,
  note         text not null check (char_length(note) between 1 and 2000),
  reported_by  uuid not null default auth.uid(),
  created_at   timestamptz not null default now()
);
comment on table public.problem_reports is 'One row per "Report a problem". Read by the lead on Fridays; never changes a decision by itself.';

-- =====================================================================
-- Row-level security and grants
-- =====================================================================
alter table public.advisors            enable row level security;
alter table public.availability        enable row level security;
alter table public.availability_notes  enable row level security;
alter table public.shifts              enable row level security;
alter table public.team_meetings       enable row level security;
alter table public.settings            enable row level security;
alter table public.coverage_requests   enable row level security;
alter table public.coverage_messages   enable row level security;
alter table public.lessons             enable row level security;
alter table public.problem_reports     enable row level security;

revoke all on public.advisors, public.availability, public.availability_notes, public.shifts,
              public.team_meetings, public.settings, public.coverage_requests,
              public.coverage_messages, public.lessons, public.problem_reports
  from anon, authenticated;

-- Advisors: every signed-in advisor sees the roster (names, emails, teams);
-- hour limits are visible to the lead and to the advisor themself only.
grant select (id, first_name, last_name, email, team, is_lead, active, synthetic) on public.advisors to authenticated;
create policy advisors_read on public.advisors for select to authenticated
  using (public.current_advisor_id() is not null);
-- Your own profile, including your hour range.
create or replace function public.my_profile()
returns table (id uuid, first_name text, last_name text, email text, team text,
               is_lead boolean, min_hours numeric, max_hours numeric)
language sql stable security definer set search_path = public as $$
  select id, first_name, last_name, email, team, is_lead, min_hours, max_hours
  from public.advisors where user_id = auth.uid() and active
$$;
revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

-- Availability and notes: your own rows, or every row if you are the lead.
grant select on public.availability to authenticated;
create policy availability_read on public.availability for select to authenticated
  using (advisor_id = public.current_advisor_id() or public.is_lead());

grant select on public.availability_notes to authenticated;
create policy notes_read on public.availability_notes for select to authenticated
  using (advisor_id = public.current_advisor_id() or public.is_lead());

-- Schedule and team meetings: every signed-in advisor.
grant select on public.shifts to authenticated;
create policy shifts_read on public.shifts for select to authenticated
  using (public.current_advisor_id() is not null);

grant select on public.team_meetings to authenticated;
create policy meetings_read on public.team_meetings for select to authenticated
  using (public.current_advisor_id() is not null);

-- Settings: everyone signed in can read; only the lead changes value, with a reason.
grant select on public.settings to authenticated;
grant update (value, reason, changed_by, changed_at) on public.settings to authenticated;
create policy settings_read on public.settings for select to authenticated
  using (public.current_advisor_id() is not null);
create policy settings_lead_update on public.settings for update to authenticated
  using (public.is_lead())
  with check (public.is_lead() and char_length(btrim(reason)) >= 3);

-- Coverage requests and messages: your own, or all for the lead. Writes go through the agent function only.
grant select on public.coverage_requests to authenticated;
create policy requests_read on public.coverage_requests for select to authenticated
  using (requester_id = public.current_advisor_id() or public.is_lead());

grant select on public.coverage_messages to authenticated;
create policy messages_read on public.coverage_messages for select to authenticated
  using (public.is_lead() or exists (
    select 1 from public.coverage_requests r
    where r.id = request_id and r.requester_id = public.current_advisor_id()));

-- Lessons: the lead reads them all and can switch any one off (active only).
grant select on public.lessons to authenticated;
grant update (active) on public.lessons to authenticated;
create policy lessons_read on public.lessons for select to authenticated using (public.is_lead());
create policy lessons_switch on public.lessons for update to authenticated
  using (public.is_lead()) with check (public.is_lead());

-- Problem reports: anyone signed in can file one; only the lead reads them.
grant insert (record_type, record_id, note) on public.problem_reports to authenticated;
grant select on public.problem_reports to authenticated;
create policy reports_insert on public.problem_reports for insert to authenticated
  with check (public.current_advisor_id() is not null and reported_by = auth.uid());
create policy reports_read on public.problem_reports for select to authenticated using (public.is_lead());
