-- Advisors submit their availability in the app (replaces filling in the Google Sheet).
-- One row per advisor per term. Advisors can see and change only their own row, and only while
-- submissions are open (the "availability_open" switch and the "availability_deadline" date).
-- The lead reads everyone's submissions; the agent turns them into a draft schedule.
create table public.availability_submissions (
  advisor_id      uuid not null references public.advisors(id) on delete cascade,
  term            text not null,
  status          text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  grid            jsonb not null default '[]',   -- [{weekday, block_start "HH:MM", status: preferred|available|busy, label}]
  preferred_min   numeric(4,1) check (preferred_min is null or preferred_min >= 0),
  preferred_max   numeric(4,1) check (preferred_max is null or preferred_max > 0),
  note            text check (char_length(note) <= 1000),
  submitted_at    timestamptz,
  updated_at      timestamptz not null default now(),
  primary key (advisor_id, term),
  check (preferred_min is null or preferred_max is null or preferred_min <= preferred_max),
  check (jsonb_array_length(grid) <= 200)
);
comment on table public.availability_submissions is 'One row per advisor per term: their availability grid (want / can / busy per 30 minutes), preferred hours and note, submitted in the app.';

create or replace function private.submissions_open() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value = 'true'::jsonb from public.settings where key = 'availability_open'), false)
     and (now() at time zone 'America/Los_Angeles')::date
         <= coalesce((select (value #>> '{}')::date from public.settings where key = 'availability_deadline'), current_date)
$$;
revoke all on function private.submissions_open() from public, anon;
grant execute on function private.submissions_open() to authenticated;

alter table public.availability_submissions enable row level security;
revoke all on public.availability_submissions from anon, authenticated;
grant select on public.availability_submissions to authenticated;
grant insert (advisor_id, term, status, grid, preferred_min, preferred_max, note, submitted_at, updated_at) on public.availability_submissions to authenticated;
grant update (status, grid, preferred_min, preferred_max, note, submitted_at, updated_at) on public.availability_submissions to authenticated;

create policy subs_read on public.availability_submissions for select to authenticated
  using (advisor_id = private.current_advisor_id() or private.is_lead());
create policy subs_insert_own on public.availability_submissions for insert to authenticated
  with check (advisor_id = private.current_advisor_id() and private.submissions_open()
              and term = (select value #>> '{}' from public.settings where key = 'current_term'));
create policy subs_update_own on public.availability_submissions for update to authenticated
  using (advisor_id = private.current_advisor_id() and private.submissions_open())
  with check (advisor_id = private.current_advisor_id() and private.submissions_open());

insert into public.settings (key, label, kind, value, reason) values
  ('availability_open', 'Advisors can submit or change availability', 'switch', 'true'::jsonb, 'Availability collection for the term is open'),
  ('availability_deadline', 'Last day advisors can submit availability', 'date', '"2026-12-31"'::jsonb, 'Synthetic term deadline')
on conflict (key) do nothing;
