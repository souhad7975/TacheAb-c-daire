# Projet Boutique

## Développement local

Utiliser Node.js 22.13 ou une version plus récente.

```powershell
npm install
npm start
```

Ouvrir ensuite `http://127.0.0.1:3000`. En local, l'application conserve ses données dans `data/boutique.sqlite` et ses preuves dans `data/preuves/`.

Au premier démarrage local, le terminal affiche un code commun de connexion administrateur. Garde-le privé et transmets-le à Bienvenu et Souhad. Pour définir ou remplacer ce code, configure `ADMIN_ACCESS_CODE` (12 caractères minimum) avant de démarrer le serveur.

## Déploiement sur Netlify

Netlify sert les pages statiques et exécute l'API dans une Netlify Function. Les Functions n'ont pas de disque persistant : le déploiement utilise donc PostgreSQL et le stockage privé de Supabase. Il faut créer un projet Supabase gratuit en plus du compte Netlify.

### 1. Préparer Supabase

Dans les réglages du projet Supabase, récupère :

- l'URL du projet (`SUPABASE_URL`);
- la clé secrète Supabase (`SUPABASE_SECRET_KEY`, préfixée par `sb_secret_`) — elle ne doit jamais être ajoutée au code ni aux fichiers du site. La clé legacy `service_role` reste aussi compatible.
- une chaîne de connexion PostgreSQL (`DATABASE_URL`). Le pooler Supabase en mode transaction est recommandé pour les Functions.

La Function crée les tables nécessaires et le bucket privé `preuves` au premier appel. Les fichiers restent privés et sont servis après vérification de la session et des droits d'accès.

### 2. Connecter le dépôt à Netlify

Dans Netlify, crée un site depuis le dépôt GitHub et configure ces variables d'environnement dans **Site configuration → Environment variables** :

| Variable | Valeur |
| --- | --- |
| `DATABASE_URL` | Chaîne de connexion PostgreSQL Supabase |
| `SUPABASE_URL` | URL du projet Supabase |
| `SUPABASE_SECRET_KEY` | Clé secrète Supabase `sb_secret_...` (ou `SUPABASE_SERVICE_ROLE_KEY` si tu utilises la clé legacy) |
| `ADMIN_ACCESS_CODE` | Code fort d'au moins 12 caractères, partagé en privé avec les administrateurs |

Ne publie jamais la clé `service_role`, le mot de passe PostgreSQL ou le code administrateur dans Git, le navigateur ou un message public.

Les paramètres de build sont déjà définis dans `netlify.toml` : commande `npm run build`, dossier publié `dist`, Functions dans `netlify/functions`, Node.js 22. Le script de build copie uniquement les pages et ressources publiques; il n'inclut ni la base SQLite locale ni le dossier de preuves.

Après le premier déploiement, ouvre le site Netlify et connecte-toi comme administrateur avec Bienvenu ou Souhad et le `ADMIN_ACCESS_CODE` configuré. Crée ensuite les comptes utilisateurs dans **Gestion des comptes**.

### Limite d'envoi de preuves sur Netlify

Les preuves sont transférées à l'API sous forme encodée, ce qui impose une limite de taille aux requêtes synchrones Netlify. Sur Netlify, la limite est de **3 Mo par fichier et 4 Mo au total par envoi**; en local, elle reste de 5 Mo par fichier et 15 Mo au total. Formats acceptés : PNG, JPEG, WebP, PDF, DOCX et TXT.

### Données déjà présentes en local

Le contenu existant de `data/boutique.sqlite` et `data/preuves/` n'est pas copié automatiquement dans Supabase. Le site Netlify démarre avec une base Supabase neuve. Conserve une sauvegarde locale avant le déploiement si tu dois garder ces données.

## Rôles et données

- L'inscription publique n'accepte que les noms affichés sur la page, avec leur équipe exacte : les personnes des équipes Vendeur/Acheteur ainsi que Darryl (Backend) et Germain (Sécurité). Chaque personne ne peut créer qu'un compte, même après sa suppression définitive. Les autres noms sont refusés; l'inscription ne peut créer que des comptes utilisateur. Backend et Sécurité n'ont pas encore de tâches dédiées.
- La page **Comptes** est réservée aux administrateurs : elle répertorie les comptes, leur équipe et leur origine. Un administrateur peut modifier un compte, le désactiver puis le réactiver, ou le supprimer définitivement. La suppression définitive retire le compte et ses sessions, tout en conservant les tâches, validations et preuves; les références historiques au compte sont supprimées et les actions d'un compte supprimé sont anonymisées.
- Le **Classement des points** est visible par tous les utilisateurs connectés. Les tâches validées à temps rapportent tous leurs points, celles validées en retard la moitié; une tâche encore non validée après son échéance applique la pénalité de moitié prévue au programme. Les tâches en attente ne rapportent des points qu'après validation.
- Les utilisateurs ne peuvent envoyer que les tâches qui leur sont assignées. Le serveur vérifie aussi l'équipe et les dépendances avant l'envoi et la validation.
- Seuls Bienvenu et Souhad peuvent consulter l'historique, gérer les comptes et examiner les preuves de tous les membres.
- Les preuves en attente sont visibles dans **Suivi**. Après approbation ou refus, elles sont conservées dans **Historique**.
- La session est stockée dans un cookie HttpOnly et expire après sept jours. Le cookie est sécurisé sur Netlify.

## Tests

```powershell
npm test
```
