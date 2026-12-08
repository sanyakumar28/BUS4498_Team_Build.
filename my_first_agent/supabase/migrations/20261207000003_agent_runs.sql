-- One row per agent run (including test-mode runs): used for the daily AI spending limit
-- and for seconds/cost per case. Holds no business data.
create table public.agent_runs (
  id             bigint generated always as identity primary key,
  created_at     timestamptz not null default now(),
  action         text not null,
  dry_run        boolean not null,
  model          text,
  status         text not null,
  ms             int,
  input_tokens   int,
  output_tokens  int,
  ai_called      boolean not null default false
);
comment on table public.agent_runs is 'One row per agent run: action, status, model, seconds and tokens. Used for the daily AI limit and cost reporting.';
create index agent_runs_day on public.agent_runs (created_at) where ai_called;
alter table public.agent_runs enable row level security;
revoke all on public.agent_runs from anon, authenticated;
grant select on public.agent_runs to authenticated;
create policy runs_lead_read on public.agent_runs for select to authenticated using (private.is_lead());
