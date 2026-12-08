-- Term schedule builder (T1-T4, T8).
-- One row per draft the agent builds from an uploaded availability sheet. Nothing about the
-- live schedule changes until the Peer Advisor lead approves a draft; then publish_schedule()
-- swaps in the new availability, notes and shifts in one step.
create table public.schedule_drafts (
  id              uuid primary key default gen_random_uuid(),
  term            text not null,
  status          text not null default 'draft' check (status in ('draft', 'changes_requested', 'published', 'superseded', 'rejected')),
  source_name     text,                         -- uploaded file name
  revision_of     uuid references public.schedule_drafts(id),
  lead_notes      text,                         -- the lead's "request changes" note that produced this revision
  constraints     jsonb not null default '[]',  -- lead's notes turned into rules: [{advisor_id, first_name, weekday, start, end, text}]
  availability    jsonb not null default '[]',  -- parsed grid: [{advisor_id, weekday, block_start, status, raw_cell}]
  notes           jsonb not null default '[]',  -- [{advisor_id, first_name, preferred_hours, note, hard_blocks, soft_preferences, unclear, flagged}]
  shifts          jsonb not null default '[]',  -- [{advisor_id, first_name, weekday, start, end}]
  gaps            jsonb not null default '[]',  -- slots below headcount: [{weekday, start, end, have, need}]
  hours           jsonb not null default '[]',  -- [{advisor_id, first_name, hours, min, max}]
  held            jsonb not null default '[]',  -- things the lead must look at: missing submissions, unknown names, unclear notes
  looked_at       text[] not null default '{}',
  created_by      uuid references public.advisors(id),
  created_at      timestamptz not null default now(),
  decided_by      uuid references public.advisors(id),
  decided_at      timestamptz,
  published_at    timestamptz,
  notice_sent_at  timestamptz,
  ms              int,
  input_tokens    int,
  output_tokens   int,
  model           text
);
comment on table public.schedule_drafts is 'One row per draft term schedule built from an uploaded availability sheet. Only the lead can publish one.';

-- Never publish twice: at most one published schedule per term.
create unique index schedule_drafts_one_published on public.schedule_drafts (term) where status = 'published';

alter table public.schedule_drafts enable row level security;
revoke all on public.schedule_drafts from anon, authenticated;
grant select on public.schedule_drafts to authenticated;
create policy drafts_lead_read on public.schedule_drafts for select to authenticated using (private.is_lead());

-- Publish in one transaction. Only the agent (secret key) can call it; the agent checks the
-- caller is a signed-in lead first.
create or replace function public.publish_schedule(p_draft uuid, p_lead uuid) returns int
language plpgsql security definer set search_path = public as $$
declare d public.schedule_drafts; n int;
begin
  select * into d from public.schedule_drafts where id = p_draft for update;
  if d.id is null then raise exception 'draft not found'; end if;
  if d.status <> 'draft' then raise exception 'this draft is already %', d.status; end if;
  if not exists (select 1 from public.advisors where id = p_lead and is_lead and active) then raise exception 'only a lead can publish'; end if;

  update public.schedule_drafts set status = 'superseded' where term = d.term and status = 'published';
  update public.schedule_drafts set status = 'superseded' where term = d.term and status = 'draft' and id <> d.id;

  delete from public.shifts where term = d.term;
  insert into public.shifts (advisor_id, term, weekday, start_time, end_time)
    select (s->>'advisor_id')::uuid, d.term, (s->>'weekday')::smallint, (s->>'start')::time, (s->>'end')::time
    from jsonb_array_elements(d.shifts) s;
  get diagnostics n = row_count;

  delete from public.availability where term = d.term;
  insert into public.availability (advisor_id, weekday, block_start, status, raw_cell, term)
    select (a->>'advisor_id')::uuid, (a->>'weekday')::smallint, (a->>'block_start')::time, a->>'status', a->>'raw_cell', d.term
    from jsonb_array_elements(d.availability) a;

  insert into public.availability_notes (advisor_id, term, preferred_hours, note, hard_blocks, soft_preferences, unclear, flagged, interpreted_at, interpreted_by)
    select (x->>'advisor_id')::uuid, d.term, x->>'preferred_hours', x->>'note', coalesce(x->'hard_blocks', '[]'), coalesce(x->'soft_preferences', '[]'),
           coalesce(x->'unclear', '[]'), coalesce(x->'flagged', '[]'), now(), coalesce(d.model, 'none')
    from jsonb_array_elements(d.notes) x
  on conflict (advisor_id, term) do update set preferred_hours = excluded.preferred_hours, note = excluded.note, hard_blocks = excluded.hard_blocks,
    soft_preferences = excluded.soft_preferences, unclear = excluded.unclear, flagged = excluded.flagged, interpreted_at = excluded.interpreted_at, interpreted_by = excluded.interpreted_by;

  update public.schedule_drafts set status = 'published', published_at = now(), decided_by = p_lead, decided_at = now() where id = d.id;
  return n;
end $$;
revoke all on function public.publish_schedule(uuid, uuid) from public, anon, authenticated;
