-- Headcount minimums the schedule builder reads on every run (the lead can change them in Settings).
insert into public.settings (key,label,kind,value,reason) values
 ('min_per_slot_mon_thu','Minimum advisors per slot, Monday to Thursday','number','4'::jsonb,'From our scheduling rules'),
 ('min_per_slot_fri','Minimum advisors per slot, Friday','number','2'::jsonb,'From our scheduling rules')
on conflict (key) do nothing;
