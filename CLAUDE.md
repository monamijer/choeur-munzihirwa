# CLAUDE.md — Règles de construction

Lire `docs/intent.md` et `docs/spec.md` avant tout changement.

## Conventions
- Code, identifiants, fichiers, commentaires, commits : anglais. Textes d’interface : clés i18n.
- Backend : Django 5.2 LTS, DRF, une app par domaine. Règles métier dans `services.py`, droits dans `permissions.py`.
- Frontend : modules ES, sans framework ; `textContent`, jamais `innerHTML` avec des données.
- Argent : entiers en FC. Dates : UTC en base, affichage `Africa/Lubumbashi`.
- Aucun secret ni donnée réelle dans Git (dépôt public).
- Commits : `feat:`, `fix:`, `test:`, `docs:`.

## Ordre d’un changement
modèle → migration → service et tests → API et tests de permissions → interface → hors ligne → traduction → revue → commit.

## Tests
- `pytest` : règles métier, droits de **chaque rôle** sur chaque route, idempotence de la synchronisation.
- `vitest` : file d’envoi, calculs d’affichage, i18n.
- `playwright` : connexion, appel en mode avion, encaissement.
- Un lot est fini quand ses tests passent et qu’il a été essayé sur un vrai téléphone.
- Relecture humaine obligatoire : authentification, caisse, mineurs, permissions, migrations.

## Arborescence
```
.github/workflows/   ci.yml, pages.yml
api/
  config/            settings, urls, wsgi
  accounts/ members/ events/ songs/ announcements/
  cash/ sync/ audit/
  requirements.txt
web/
  public/            manifest.json, icons/, fonts/
  src/
    core/            router, api, db, outbox, i18n, auth
    ui/              components, tokens.css
    features/        home, attendance, songs, cash, me, admin
    locales/         fr.json, en.json, sw.json
    sw.js
  tests/
docs/                intent.md, spec.md
CLAUDE.md
```

## Lots (26 décembre 2026 – 8 janvier 2027)
| Lot | Jour | Contenu | Accepté quand |
|---|---|---|---|
| 1 | 1 | Squelette, CI, PWA installable, déploiement des deux côtés | L’app s’ouvre sur un téléphone, `/api/v1/health` répond |
| 2 | 2–3 | Comptes, PIN, validation, rôles, TOTP, audit | Les tests de droits passent |
| 3 | 4 | Membres et import Excel | 100 fiches fictives importées sans doublon |
| 4 | 5–6 | Répétitions, appel, file hors ligne | Appel en mode avion, rien de perdu |
| 5 | 7 | Accueil et chants | Chants lisibles hors ligne |
| 6 | 8 | Annonces et partage | Menu de partage ouvert sur Android et iPhone |
| 7 | 9–11 | Caisse, verrous, demandes de correction | Soldes exacts sur les cas de test |
| 8 | 12 | Sauvegarde et restauration | Restauration réussie sur base vide |
| 9 | 13 | Swahili, anglais, accessibilité | Parcours complets dans les 3 langues |
| 10 | 14 | Essai avec 5 membres, corrections | Critères de `intent.md` mesurés |

En cas de retard, reporter dans cet ordre : annonces, rapports, import Excel.

## Release
- Work and test locally. Deploy only when releasing `v1.0.0` (manual workflow).
- Local database: `DJANGO_DEBUG=1 python manage.py migrate` after each pull that adds a migration.
