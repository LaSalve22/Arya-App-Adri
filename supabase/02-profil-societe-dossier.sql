-- MADRIMMO · étape 2 : profil des membres, fiche société, dossier de pièces des projets.
-- À exécuter une fois dans Supabase → SQL Editor (après schema.sql). Ré-exécutable sans risque.

-- 1. Profil : coordonnées et préférences d'analyse, modifiables par chaque membre sur sa propre ligne.
alter table membres add column if not exists telephone text;
alter table membres add column if not exists email_contact text;
alter table membres add column if not exists preferences jsonb not null default '{}'::jsonb;
drop policy if exists "membre modifie sa fiche" on membres;
create policy "membre modifie sa fiche" on membres for update
  using (lower(email) = lower(auth.jwt() ->> 'email'))
  with check (lower(email) = lower(auth.jwt() ->> 'email'));
grant update (nom, telephone, email_contact, preferences) on membres to authenticated;

-- 2. Changement d'e-mail de connexion : la ligne du membre suit la nouvelle adresse.
create or replace function public.synchro_email_membre() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    update public.membres set email = lower(new.email) where lower(email) = lower(old.email);
  end if;
  return new;
end; $$;
drop trigger if exists synchro_email_membre on auth.users;
create trigger synchro_email_membre after update of email on auth.users
  for each row execute function public.synchro_email_membre();

-- 3. Société : une seule fiche, commune aux membres.
create table if not exists societe (
  id int primary key default 1 check (id = 1),
  donnees jsonb not null default '{}'::jsonb,
  maj_le timestamptz not null default now()
);
alter table societe enable row level security;
drop policy if exists "societe des membres" on societe;
create policy "societe des membres" on societe for all using (est_membre()) with check (est_membre());
grant select, insert, update on societe to authenticated;
insert into societe (id) values (1) on conflict (id) do nothing;

-- 4. Dossier de pièces : stockage privé « pieces », réservé aux membres.
insert into storage.buckets (id, name, public, file_size_limit)
values ('pieces', 'pieces', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;
drop policy if exists "pieces lecture membres" on storage.objects;
drop policy if exists "pieces ajout membres" on storage.objects;
drop policy if exists "pieces modif membres" on storage.objects;
drop policy if exists "pieces suppression membres" on storage.objects;
create policy "pieces lecture membres" on storage.objects for select to authenticated using (bucket_id = 'pieces' and public.est_membre());
create policy "pieces ajout membres" on storage.objects for insert to authenticated with check (bucket_id = 'pieces' and public.est_membre());
create policy "pieces modif membres" on storage.objects for update to authenticated using (bucket_id = 'pieces' and public.est_membre());
create policy "pieces suppression membres" on storage.objects for delete to authenticated using (bucket_id = 'pieces' and public.est_membre());
