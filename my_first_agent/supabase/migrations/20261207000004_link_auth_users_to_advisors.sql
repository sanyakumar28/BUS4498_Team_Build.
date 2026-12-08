-- When a builder or lead creates a sign-in account (Authentication -> Users -> Add user),
-- link it to the advisor with the same email. Accounts with no matching advisor get no access.
create or replace function private.link_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.advisors set user_id = new.id
  where lower(email) = lower(new.email) and user_id is null;
  return new;
end $$;
revoke all on function private.link_new_user() from public, anon, authenticated;
drop trigger if exists link_new_user on auth.users;
create trigger link_new_user after insert on auth.users
  for each row execute function private.link_new_user();
-- Link any accounts that already exist.
update public.advisors a set user_id = u.id from auth.users u
where lower(u.email) = lower(a.email) and a.user_id is null;
