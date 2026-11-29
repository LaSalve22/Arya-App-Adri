# Base partagée MADRIMMO (Supabase)

1. Exécuter `schema.sql` dans Supabase → SQL Editor (remplacer les e-mails d'exemple par ceux des membres).
2. Exécuter `02-profil-societe-dossier.sql` : profil des membres, fiche société, stockage privé « pieces » du dossier de projet.
3. Exécuter `03-projets-prives.sql` : projets privés, visibles par leur seul créateur (projet, journal et pièces).
4. Exécuter `04-etudes.sql` : études de marché enregistrées (menu Marché), partagées ou privées.
5. Authentication : désactiver les inscriptions, créer les comptes des membres (Auto Confirm).
6. Authentication → URL Configuration → Redirect URLs : ajouter l'adresse de l'appli (et celle de test) pour « Mot de passe oublié » et le changement d'e-mail.
7. Vercel → Settings → Environment Variables (type non secret, `NEXT_PUBLIC_` étant lu par le navigateur) :
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (clé anon public ou Publishable, jamais service_role)
   - pendant les tests : environnement **Preview** uniquement.

Vérifications dans le SQL Editor :

```sql
set role anon; select count(*) from projets; reset role;          -- attendu : permission denied ou 0
set role authenticated; select count(*) from projets; reset role; -- attendu : 0 (RLS filtre sur les membres)
```
