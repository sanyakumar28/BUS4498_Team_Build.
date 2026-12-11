-- Coverage requests are now delivered inside ShiftMatch. Each coworker the requester picks gets an
-- "offer" they can accept or decline on the Shifts to cover tab. Gmail only sends a short
-- notification with a link. Writes go through the agent function only (same rule as before).

-- 1. Two new request statuses: covered (a coworker accepted) and declined (everyone asked said no).
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.coverage_requests'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%recommended%' loop
    execute format('alter table public.coverage_requests drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.coverage_requests add constraint coverage_requests_status_check
  check (status in ('submitted', 'returned', 'needs_info', 'no_eligible', 'recommended',
                    'sent', 'covered', 'declined', 'cancelled', 'failed'));

-- 2. A covered shift counts as taken: no second request for it. (A declined or cancelled one frees it.)
drop index if exists public.coverage_requests_one_open;
create unique index coverage_requests_one_open
  on public.coverage_requests (requester_id, shift_date, start_time)
  where status in ('submitted', 'recommended', 'sent', 'covered');

-- 3. One offer per coworker per request.
create table public.coverage_offers (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.coverage_requests(id) on delete restrict,
  advisor_id   uuid not null references public.advisors(id) on delete restrict,
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'closed')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  unique (request_id, advisor_id)
);
comment on table public.coverage_offers is 'One row per coworker a coverage request was sent to. pending until they accept or decline; closed when someone else covered it or the requester withdrew it.';
create index coverage_offers_advisor_idx on public.coverage_offers (advisor_id, status);

alter table public.coverage_offers enable row level security;
revoke all on public.coverage_offers from anon, authenticated;
grant select on public.coverage_offers to authenticated;
-- You see your own offers, the offers on requests you made, and (as lead) all of them.
create policy offers_read on public.coverage_offers for select to authenticated
  using (advisor_id = private.current_advisor_id() or private.is_lead() or exists (
    select 1 from public.coverage_requests r
    where r.id = request_id and r.requester_id = private.current_advisor_id()));

-- 4. What a coworker may see about a request sent to them: the shift, who asked, and the message.
-- Nothing else from the request (rankings, flags, who else was asked) is exposed.
create or replace function public.my_coverage_offers()
returns table (offer_id uuid, request_id uuid, offer_status text, request_status text,
               requester_first_name text, covered_by_first_name text,
               shift_date date, start_time time, end_time time,
               message text, sent_at timestamptz, responded_at timestamptz)
language sql stable security definer set search_path = public as $$
  select o.id, r.id, o.status, r.status, a.first_name, c.first_name,
         r.shift_date, r.start_time, r.end_time, m.body, m.approved_at, o.responded_at
  from public.coverage_offers o
  join public.coverage_requests r on r.id = o.request_id
  join public.advisors a on a.id = r.requester_id
  left join public.advisors c on c.id = r.covered_by
  left join public.coverage_messages m on m.request_id = r.id
  where o.advisor_id = (select id from public.advisors where user_id = auth.uid() and active)
  order by r.shift_date desc, r.start_time desc
$$;
revoke all on function public.my_coverage_offers() from public, anon;
grant execute on function public.my_coverage_offers() to authenticated;

-- 5. Saved drafts of the Request coverage form (private to each advisor; no AI, no cost).
create table public.coverage_drafts (
  id          uuid primary key default gen_random_uuid(),
  advisor_id  uuid not null references public.advisors(id) on delete cascade,
  shift_date  date,
  shift_start time,
  part_start  time,
  part_end    time,
  reason      text check (char_length(reason) <= 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.coverage_drafts is 'A saved, unsent Request coverage form. Only its owner can see or change it.';
alter table public.coverage_drafts enable row level security;
revoke all on public.coverage_drafts from anon, authenticated;
grant select, insert, update, delete on public.coverage_drafts to authenticated;
create policy drafts_own on public.coverage_drafts for all to authenticated
  using (advisor_id = private.current_advisor_id())
  with check (advisor_id = private.current_advisor_id());
