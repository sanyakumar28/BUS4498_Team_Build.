-- A requester may remove several coworkers in one request: allow one lesson per person per outcome.
alter table public.lessons drop constraint lessons_learned_from_outcome_key;
alter table public.lessons add constraint lessons_one_per_topic unique (learned_from, outcome, topic);
