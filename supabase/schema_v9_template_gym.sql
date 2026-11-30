-- Muscu Tracker — associe chaque template de séance à une salle
-- À exécuter une fois dans : Supabase Dashboard > SQL Editor > New query

alter table session_templates
  add column if not exists gym_id uuid references gyms(id) on delete set null;

create index if not exists session_templates_gym_idx on session_templates(gym_id);

-- Les templates existants (créés avant cette colonne) étaient tous "Wellness" :
-- on les rattache à cette salle plutôt que de les laisser sans salle.
update session_templates
set gym_id = (select id from gyms where name = 'Wellness' limit 1)
where gym_id is null;

-- La séance du 2026-11-30 démarrée depuis le template "Wellness - Dos/Pec/Tri" sans salle (le bug
-- corrigé ci-dessus) a été rattachée à Wellness directement en base, après vérification de ses séries.
