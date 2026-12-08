-- SYNTHETIC: availability submissions for every test advisor except Pia (so a live demo can show
-- Pia submitting). Copied from the synthetic availability already loaded by seed_synthetic.sql.
insert into public.availability_submissions (advisor_id, term, status, grid, preferred_min, preferred_max, note, submitted_at)
select a.id, 'Synthetic Term 2026-27', 'submitted',
  (select jsonb_agg(jsonb_build_object('weekday', v.weekday, 'block_start', to_char(v.block_start, 'HH24:MI'), 'status', v.status,
           'label', case when v.status = 'busy' then v.raw_cell else '' end) order by v.weekday, v.block_start)
     from public.availability v where v.advisor_id = a.id),
  split_part(n.preferred_hours, '-', 1)::numeric, split_part(n.preferred_hours, '-', 2)::numeric, n.note,
  now() - (random() * interval '5 days')
from public.advisors a join public.availability_notes n on n.advisor_id = a.id
where a.synthetic and a.first_name <> 'Pia'
on conflict (advisor_id, term) do nothing;
