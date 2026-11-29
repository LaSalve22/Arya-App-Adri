-- MADRIMMO · étape 3 : projets privés (visibles par leur seul créateur, partageables ensuite).
-- À exécuter une fois dans Supabase → SQL Editor, après 02-profil-societe-dossier.sql. Ré-exécutable sans risque.

alter table projets add column if not exists prive boolean not null default false;

-- Projets : un projet privé n'est lu, modifié ou supprimé que par son créateur.
-- Seul le créateur peut rendre un projet privé (with check).
drop policy if exists "projets des membres" on projets;
create policy "projets des membres" on projets for all
  using (est_membre() and (not prive or lower(cree_par) = lower(auth.jwt() ->> 'email')))
  with check (est_membre() and (not prive or lower(coalesce(cree_par, auth.jwt() ->> 'email')) = lower(auth.jwt() ->> 'email')));

-- Journal : suit la visibilité de son projet (la sous-requête passe elle-même par la règle ci-dessus).
drop policy if exists "journal des membres" on journal;
create policy "journal des membres" on journal for all
  using (est_membre() and exists (select 1 from projets p where p.id = projet_id))
  with check (est_membre() and exists (select 1 from projets p where p.id = projet_id));

-- Pièces du dossier : le premier dossier du chemin est l'identifiant du projet, qui doit être visible.
drop policy if exists "pieces lecture membres" on storage.objects;
drop policy if exists "pieces ajout membres" on storage.objects;
drop policy if exists "pieces modif membres" on storage.objects;
drop policy if exists "pieces suppression membres" on storage.objects;
create policy "pieces lecture membres" on storage.objects for select to authenticated using (
  bucket_id = 'pieces' and public.est_membre()
  and exists (select 1 from public.projets p where p.id::text = (storage.foldername(name))[1]));
create policy "pieces ajout membres" on storage.objects for insert to authenticated with check (
  bucket_id = 'pieces' and public.est_membre()
  and exists (select 1 from public.projets p where p.id::text = (storage.foldername(name))[1]));
create policy "pieces modif membres" on storage.objects for update to authenticated using (
  bucket_id = 'pieces' and public.est_membre()
  and exists (select 1 from public.projets p where p.id::text = (storage.foldername(name))[1]));
create policy "pieces suppression membres" on storage.objects for delete to authenticated using (
  bucket_id = 'pieces' and public.est_membre()
  and exists (select 1 from public.projets p where p.id::text = (storage.foldername(name))[1]));
