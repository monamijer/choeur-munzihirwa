# spec.md — Spécification v0.2

## 1. Architecture
```
PWA (vanilla JS + Vite) on GitHub Pages
  IndexedDB: cache + outbox        Service worker: app shell
            |  HTTPS / JSON
Django 5.2 LTS + DRF on PythonAnywhere -> SQLite, media files
```
- Routage par `#`, chemins relatifs (GitHub Pages).
- Une organisation GitHub dédiée, pour que l’origine `*.github.io` ne soit partagée avec aucun autre site.
- CORS limité à cette origine. Jeton dans l’en-tête `Authorization`, pas de cookie inter-sites.
- CSP stricte, aucun script tiers, polices embarquées.

## 2. Comptes et permissions
- `Member` (la personne) est distinct de `User` (le compte) : un membre sans smartphone existe sans compte.
- Chaque membre peut avoir un compte, même sans téléphone, et se connecter depuis n’importe quel appareil.
- Identifiant : nom d’utilisateur (ex. `jerome.bahati`), téléphone ou e-mail ; les deux derniers sont facultatifs.
- Appareil emprunté : option « Ce n’est pas mon téléphone » (rien n’est conservé après fermeture, pas d’appel hors ligne).
- Secret : PIN de 6 chiffres. Blocage de 15 min après 5 échecs.
- PIN oublié : l’administrateur remet un code temporaire à usage unique.
- Administrateurs et trésorier : second facteur TOTP **facultatif** (gratuit). Une fois activé, il est exigé à chaque connexion.
- Session par appareil, jeton haché en base, 30 jours, révocable.
- Aucun envoi d’e-mail ou de SMS en V1.

| Rôle | Membres | Appel | Chants | Caisse | Réglages |
|---|---|---|---|---|---|
| Administrateur | CRUD | CRUD | CRUD | Voit, approuve | Oui |
| Chef de chœur | Lit les noms | Lit | CRUD | Ses données | Non |
| Disciplinaire | Lit | Saisit | Lit | Ses données | Non |
| Trésorier | Lit les noms | Ses données | Lit | Saisit | Non |
| Secrétaire | Crée, modifie | Lit | Lit | Ses données | Non |
| Choriste | Lui-même | Ses présences | Lit | Ses données | Non |

Les rôles sont des `Group` Django composés à partir d’une liste fermée de permissions. Le dernier administrateur ne peut pas être retiré.

## 3. Modèle de données
Toutes les tables : `id` (UUID), `created_at`, `updated_at`, `version`.

| Entité | Champs principaux | Relations |
|---|---|---|
| `User` | username, phone?, email?, pin_hash, status | 1–1 `Member` |
| `Member` | full_name, birth_date, status, joined_on, guardian_name, guardian_phone, consent_on | |
| `DeviceSession` | token_hash, expires_at, revoked_at | `User` |
| `Event` | type, starts_at, ends_at, place, closed_at | |
| `Attendance` | status (present, absent, late, excused), captured_at, received_late | `Event`, `Member` ; unique (event, member) |
| `Song` | title, lyrics, season, mass_part, key, tempo, pdf | |
| `EventSong` | position | `Event`, `Song` |
| `Announcement` | body, publish_at | auteur |
| `DueSetting` | amount, effective_month | |
| `Pledge` | amount, effective_month | `Member` |
| `DueAdjustment` | amount, month, reason | `Member` (exemption, reprise) |
| `CashEntry` | direction, amount, category, label, occurred_on, reverses | `Member?`, `Event?` |
| `ChangeRequest` | reason, proposed_data, status, decided_by | cible |
| `AuditLog` | actor, action, object, before, after | ajout seul |
| `LoginEvent` | success, device, at | `User?` |
| `SyncOperation` | op_id unique, result | `User` |

## 4. Règles métier
**Cotisations** (entiers en FC)
- Les cotisations commencent en **janvier 2027**. Le directeur peut exempter un membre.
- Dû d’un mois = le plus grand entre le montant par défaut et l’engagement du membre.
- Un nouvel engagement ou un nouveau montant s’applique au mois suivant : le passé ne change pas.
- Solde = dus depuis l’adhésion + ajustements − paiements. Les paiements couvrent d’abord le mois le plus ancien.
- En retard : mois terminé et non couvert.
- Relevé annuel : dus, payé, reste.

**Verrous**
- Appel : modifiable jusqu’à 48 h après la fin de la répétition.
- Caisse : modifiable ou annulable 24 h après la saisie, jamais effacée.
- Après : `ChangeRequest` approuvée par un administrateur différent du demandeur. En caisse, l’approbation crée une contre-écriture.
- Une saisie hors ligne reçue après le délai est marquée `received_late` pour contrôle : l’heure d’un téléphone ne fait pas foi.

**Hors ligne**
- Chaque écriture va dans la file locale avec un `op_id`. Le serveur ignore un `op_id` déjà traité.
- Envoi à l’ouverture, au retour du réseau et par un bouton.
- Version dépassée : rien n’est écrasé, le responsable choisit.
- La déconnexion efface les données locales ; elle prévient s’il reste des saisies non envoyées.
- L’approbation, les rôles et les réglages exigent le réseau.

## 5. API (`/api/v1/`)
| Méthode et route | Usage |
|---|---|
| `POST auth/register`, `auth/login`, `auth/logout` | Compte et session |
| `GET me`, `GET me/dues?year=` | Profil, relevé |
| `POST me/pledge` | Augmenter sa cotisation |
| `GET accounts/pending`, `POST accounts/{id}/approve` | Validation |
| `members`, `events`, `songs`, `announcements` | CRUD selon permission |
| `events/{id}/attendance` | Feuille d’appel |
| `cash/entries`, `cash/entries/{id}/void`, `cash/balance` | Caisse |
| `change-requests`, `change-requests/{id}/decide` | Exceptions |
| `POST sync/push`, `GET sync/pull?cursor=` | Synchronisation filtrée par rôle |
| `POST import/members/preview`, `import/members/commit` | Excel (`openpyxl`) |
| `audit`, `logins`, `reports/{name}.csv`, `backup` | Administration |

Erreurs : `{"code": "...", "message_key": "..."}`, traduites côté client. Listes paginées.

## 6. Écrans
Barre du bas, quatre onglets au plus : **Accueil, Chants, [Appel | Caisse | Gérer selon le rôle], Moi**.

```
ACCUEIL                          APPEL                      (intention : veiller les uns sur les autres)
[couleur liturgique du jour]     Répétition · sam. 16:00
Prochaine répétition 16:00       [Rechercher un nom]
Chants du jour          >        [Tous présents]
Ma cotisation : à jour  >        Aline M.      (Présent)
Annonces                         Baraka K.     (Absent)
                                 62/100 · Enregistré sur ce téléphone

CHANTS  (apprendre)              CAISSE  (rendre compte)
[Rechercher]                     Solde : 84 000 FC
[Avent][Noël][Carême][Pâques]    [+ Recevoir]   [− Dépenser]
Titre · moment de la messe >     Dernières écritures >

MOI  (servir fidèlement)         CONNEXION  (entrer dans le chœur)
Nom, rôle                        Téléphone ou e-mail
Payé cette année / reste         PIN
Mes présences, langue            [Entrer]  Créer un compte
```
- « Recevoir » : membre, montant prérempli, valider, reçu.
- « Dépenser » : motif avec autocomplétion à partir des événements, montant, valider.
- Appel : un toucher change l’état ; « Annuler » reste disponible.

## 7. Design system
**Deux thèmes :** nocturne (recueillement) et parchemin (lisible au soleil). Contrastes calculés, tous au-dessus de 4,5:1.

| Jeton | Nocturne | Parchemin | Contraste (noct. / parch.) |
|---|---|---|---|
| `--bg` / `--surface` | #120D14 / #1E1522 | #F6F0E4 | |
| `--text` | #F3EBDD | #1F1620 | 15,0 / 15,5 |
| `--muted` | #B9AD9F | #5E5058 | 8,0 / 6,7 |
| `--gold` | #D4AF5A | #7A5A0F | 8,5 / 5,6 |
| `--primary` (texte #FFFFFF) | #185AEF | idem | 5,6 |
| `--liturgical-red` (texte #FFF8EC) | #8E1B2C | idem | 8,5 |
| `--present` | #8FCB9B | #1F6B3A | 9,4 / 5,7 |
| `--absent` | #F0969E | #8E1B2C | 8,1 / 7,9 |

- **Typographie :** EB Garamond pour les titres et les paroles, Source Sans 3 pour l’interface ; fichiers locaux réduits. Base 17 px, échelle 14, 17, 22, 28.
- **Espacements :** 4, 8, 12, 16, 24, 32 px. Listes à filets fins plutôt que des cartes. Rayon 8 px.
- **Iconographie :** traits de 1,75 px, pictogrammes courants, toujours avec un mot.
- **Composants :** barre d’onglets, ligne de liste, bouton principal, sélecteur d’état, champ avec autocomplétion, feuille basse, message « Annuler », indicateur d’envoi.
- **Mouvement :** 120 à 200 ms, supprimé si `prefers-reduced-motion`.
- **Couleur liturgique :** un filet vert, violet, blanc ou rouge selon le jour, avec le nom du temps ; le directeur peut corriger.
- **Photographie :** réelle et contemplative. Mains tenant un cierge, clair-obscur, vitraux, chœur en contre-jour. Une seule image, sur la connexion. Aucune image générée, aucun visage de mineur sans accord.

- **Logo :** bleu #185AEF et rouge #E40D0F relevés dans le fichier. Toujours sur un médaillon blanc, jamais recoloré. Le bleu porte les actions, le pourpre les fonds nocturnes, l’or les titres.

## 8. Partage des publications
Après publication d’une annonce, le directeur touche **Partager** : le menu du téléphone (Web Share API) propose les applications installées, avec copie du texte en secours. Coût nul, aucun mot de passe de réseau social stocké. La publication automatique est écartée : X facture son API, Meta exige une application configurée et parfois une revue. Une annonce est privée par défaut ; jamais de nom ni de photo de mineur sans accord du tuteur.

## 9. Traductions
Clés dans `fr.json` (source), `en.json`, `sw.json`. Je rédige et relis l’anglais et le swahili ; un locuteur d’Uvira valide le swahili local avant publication.

## 10. Points de vigilance
1. Import Excel : aperçu obligatoire, les anciens soldes entrent en `DueAdjustment`, pas en argent reçu.
2. Sauvegarde : fichier chiffré par phrase secrète, téléchargé par un administrateur, jamais dans Git.
3. iPhone : installation par Safari « Sur l’écran d’accueil » ; pas de synchronisation en tâche de fond.
4. SQLite : transactions courtes.
5. Mises à jour du service worker : ne jamais vider la file d’envoi.
6. Notifications (plus tard) : tester les services Apple et Google depuis le compte gratuit avant de les promettre.
