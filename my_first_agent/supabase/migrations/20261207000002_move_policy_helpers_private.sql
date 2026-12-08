-- The security rules need these helpers, but the website never needs to call them directly.
-- Moving them to a schema the API doesn't expose removes the /rpc endpoints; policies keep working.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
alter function public.current_advisor_id() set schema private;
alter function public.is_lead() set schema private;
alter function private.current_advisor_id() set search_path = public;
alter function private.is_lead() set search_path = public;
-- my_profile() stays public on purpose: it returns only the caller's own row.
create or replace function public.my_profile()
returns table (id uuid, first_name text, last_name text, email text, team text,
               is_lead boolean, min_hours numeric, max_hours numeric)
language sql stable security definer set search_path = public as $$
  select id, first_name, last_name, email, team, is_lead, min_hours, max_hours
  from public.advisors where user_id = auth.uid() and active
$$;
