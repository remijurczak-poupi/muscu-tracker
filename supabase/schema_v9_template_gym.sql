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

-- ATTENTION : bug qui vient d'être corrigé (démarrer depuis un template ne proposait aucune salle),
-- donc les séances récentes sans salle sont très probablement concernées. Mais si tu as aussi des
-- séances volontairement sans salle (entraînement à la maison, etc.), NE PAS lancer ce bloc tel quel :
-- adapte-le (par ex. "and started_at > '2026-11-28'") pour ne viser que les séances à corriger.
-- update workout_sessions
-- set gym_id = (select id from gyms where name = 'Wellness' limit 1)
-- where gym_id is null;
