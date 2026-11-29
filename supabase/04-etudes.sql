-- MADRIMMO · étape 4 : études de marché enregistrées, partagées entre les membres (option privée comme les projets).
-- À exécuter une fois dans Supabase → SQL Editor, après 03-projets-prives.sql. Ré-exécutable sans risque.

create table if not exists etudes (
  id uuid primary key default gen_random_uuid(),
  titre text not null,
  perimetre jsonb not null,
  donnees jsonb not null,
  synthese text,
  notes text,
  prive boolean not null default false,
  cree_par text default (auth.jwt() ->> 'email'),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);

alter table etudes enable row level security;
drop policy if exists "etudes des membres" on etudes;
create policy "etudes des membres" on etudes for all
  using (est_membre() and (not prive or lower(cree_par) = lower(auth.jwt() ->> 'email')))
  with check (est_membre() and (not prive or lower(coalesce(cree_par, auth.jwt() ->> 'email')) = lower(auth.jwt() ->> 'email')));
grant select, insert, update, delete on etudes to authenticated;

drop trigger if exists touche_maj on etudes;
create trigger touche_maj before update on etudes for each row execute function touche_maj();
