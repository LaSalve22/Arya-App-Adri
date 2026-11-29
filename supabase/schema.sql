-- MADRIMMO · base partagée (Supabase, région Europe). Copie de référence du script exécuté dans l'éditeur SQL.
-- Les e-mails réels des membres ne sont PAS dans ce dépôt public : remplacer les exemples avant exécution.

create table if not exists membres (
  email text primary key,
  nom text not null
);
insert into membres (email, nom) values
  ('membre1@exemple.fr', 'Prénom 1'),
  ('membre2@exemple.fr', 'Prénom 2')
on conflict (email) do nothing;

create or replace function est_membre() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membres where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

create table if not exists projets (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('MDB', 'RP')),
  titre text not null,
  adresse text,
  lon double precision,
  lat double precision,
  code_insee text,
  etape text not null default 'repere',
  archive boolean not null default false,
  motif_archive text,
  donnees jsonb not null default '{}'::jsonb,
  bp_initial jsonb,
  cree_par text default (auth.jwt() ->> 'email'),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);

create table if not exists journal (
  id bigint generated always as identity primary key,
  projet_id uuid not null references projets(id) on delete cascade,
  type text not null,
  contenu jsonb not null default '{}'::jsonb,
  auteur text default (auth.jwt() ->> 'email'),
  le timestamptz not null default now()
);

alter table membres enable row level security;
alter table projets enable row level security;
alter table journal enable row level security;

create policy "membres lisibles par les membres" on membres for select using (est_membre());
create policy "projets des membres" on projets for all using (est_membre()) with check (est_membre());
create policy "journal des membres" on journal for all using (est_membre()) with check (est_membre());

-- Droits des comptes connectés uniquement (jamais « anon ») : RLS filtre ensuite sur est_membre().
-- Nécessaire quand le projet Supabase n'accorde pas de droits automatiques sur les nouvelles tables.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.projets, public.journal to authenticated;
grant select on public.membres to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.est_membre() to authenticated;

create or replace function touche_maj() returns trigger language plpgsql as $$
begin new.maj_le = now(); return new; end; $$;
drop trigger if exists touche_maj on projets;
create trigger touche_maj before update on projets for each row execute function touche_maj();

-- Suite : 02-profil-societe-dossier.sql (profil, société, dossier de pièces), puis 03-projets-prives.sql et 04-etudes.sql.
-- Authentication → Sign In / Providers : désactiver les inscriptions ; créer les 2 comptes à la main (Auto Confirm).
