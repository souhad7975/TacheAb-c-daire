# Projet Boutique

## Lancer le site

Utiliser Node.js 22.13 ou une version plus récente (SQLite est fourni avec Node).

```powershell
npm start
```

Ouvrir ensuite `http://127.0.0.1:3000`. Le programme renvoie les visiteurs non connectés vers la connexion utilisateur.

Pour accéder au site depuis un téléphone connecté au même Wi-Fi privé, démarrer le serveur ainsi :

```powershell
$env:HOST = "0.0.0.0"
npm start
```

Trouver l'adresse IPv4 de l'ordinateur avec `ipconfig`, puis ouvrir `http://ADRESSE-IP:3000` sur le téléphone. Cet accès est limité au réseau local, mais utilise HTTP : ne pas l'utiliser sur un Wi-Fi public. Pour un accès depuis Internet, déployer avec HTTPS.

Au premier démarrage, le terminal affiche un code commun de connexion administrateur. Conserve-le et transmets-le en privé à Bienvenu et Souhad. Sur `/admin-login.html`, chacun choisit son nom puis saisit ce même code. Aucun autre nom ne peut accéder à l'administration. Le code est stocké sous forme hachée dans la base et reste valable après un redémarrage. Si tu le perds, définis `ADMIN_ACCESS_CODE` (12 caractères minimum) avant de relancer le serveur pour le remplacer.

Les autres personnes se connectent sur `/login.html`. L'inscription utilisateur est ouverte mais ne peut créer que des comptes utilisateur. Les identifiants Kwami, Abdou, Wassi et `irene` sont réservés; un administrateur les crée depuis `/admin-users.html` et remet les mots de passe provisoires en privé. Les utilisateurs ne peuvent envoyer que les tâches qui leur sont assignées. Les autres personnes peuvent s'inscrire comme utilisateurs, mais ne peuvent pas soumettre les tâches d'autrui.

## Données et rôles

- `data/boutique.sqlite` contient les tâches, leurs responsables, les utilisateurs, les sessions, les envois de preuves et leur historique.
- `data/preuves/` contient les preuves envoyées (PNG, JPEG, WebP, PDF, DOCX ou TXT). Chaque envoi accepte jusqu'à 5 fichiers, 5 Mo par fichier et 15 Mo au total.
- `schema.sql` décrit les tables SQLite. Les événements d'envoi, d'approbation et de refus sont conservés.
- Le programme exige une session. La connexion admin est séparée; seuls les comptes de Bienvenu et Souhad peuvent accéder à l'historique, à la gestion des comptes et aux preuves de tous les membres.
- Un utilisateur ne peut envoyer que les preuves des tâches qui lui sont assignées; le serveur vérifie aussi l'équipe et les dépendances avant l'envoi et la validation.
- Les tâches commencent le 21 décembre 2026. Les échéances des phases vont du 28 décembre au 1er février 2027; la tâche finale est prévue le 8 février.
- Les preuves en attente sont visibles dans la section Suivi pour Bienvenu et Souhad. Après approbation ou refus, elles quittent cette file et sont enregistrées dans Historique.

La session est enregistrée dans un cookie HttpOnly et expire après sept jours. Par défaut, le serveur écoute seulement sur cette machine (`127.0.0.1`); pour plusieurs machines, déployer le serveur sur un hébergement commun et utiliser HTTPS. Si HTTPS se termine sur un proxy, démarrer Node avec `COOKIE_SECURE=true`.

## Tests

```powershell
npm test
```
