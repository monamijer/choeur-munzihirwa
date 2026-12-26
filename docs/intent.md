# intent.md — Application du Chœur Christophe Munzihirwa

**Version 0.3.** Les Petits Chanteurs, paroisse Saints Anges Gardiens de Namianda, diocèse d’Uvira.

## Intention
Permettre au chœur de se rassembler, apprendre, servir la liturgie (rite romain) et rendre compte, y compris pour un membre qui lit peu.
Priorités en cas de conflit : **protéger, simplifier, élever**.

## Décisions confirmées
| Sujet | Décision |
|---|---|
| Effectif | Au moins 100 membres, environ 30 % de mineurs |
| Appareils | Environ 50 % avec smartphone, dont des iPhone (20 %) |
| Réseau | Instable : hors ligne d’abord |
| Administrateurs | Directeur et président(e) du chœur |
| Comptes | Téléphone ou e-mail, validés par l’administrateur, qui attribue les permissions |
| Verrous | Appel : 48 h. Caisse : 24 h |
| Cotisation | 1000 FC par mois par défaut ; un membre peut seulement choisir plus |
| Budget | Aucun : GitHub Pages et PythonAnywhere gratuits |
| Délai | 14 jours, un développeur |
| Langues | Français par défaut, puis anglais et swahili |
| Pupitres | Retirés |
| Parents | Pas de compte |
| Membres sans téléphone | Compte possible, connexion depuis tout appareil |
| Cotisations | Comptées à partir de janvier 2027 ; exemption possible |
| Réseaux sociaux | Partage par le menu du téléphone |
| Identité | Logo reçu, chœur affilié « Pueri Cantores » |
| Données existantes | Fichiers Excel à importer |
| Plus tard | Évangile du jour, sanctions, boutiques d’applications |

## Périmètre des 14 jours
Comptes et rôles, membres, répétitions, appel hors ligne, accueil, chants, annonces, caisse simple, import Excel, journal d’audit, sauvegarde.
**Si le délai glisse**, on reporte dans cet ordre : annonces, rapports, import Excel.

Plus tard : notifications push, planning des messes détaillé, Évangile, examens vocaux, APK et boutiques.

## Contraintes du budget nul
- SQLite, adresses `*.github.io` et `*.pythonanywhere.com`.
- 512 Mo de disque : un PDF est limité à 1 Mo.
- L’application web gratuite expire après un mois sans prolongation manuelle : rappel à l’administrateur.
- Pas de tâche planifiée : retards calculés à la consultation.
- Dépôt public pour GitHub Pages : **aucune donnée réelle, aucun Excel, aucun secret dans Git**.

## Protection des mineurs et des données
- Consentement du tuteur sur papier, enregistré par le directeur.
- Un parent consulte avec l’enfant, sur le téléphone. L’application ne recommande jamais de donner son PIN : le parent agirait sous l’identité de l’enfant et le journal deviendrait faux.
- Aucun retard de paiement visible par les autres membres.
- À vérifier par un juriste avant la mise en production : Code du numérique de la RDC (ordonnance-loi 23/010), notamment l’hébergement hors du pays.

## Critères de succès
- Appel de 100 membres en moins de 3 minutes, en mode avion.
- Zéro présence perdue ou dupliquée après synchronisation.
- Retour au toucher sous 100 ms, ouverture sous 1,5 s après installation.
- Solde de caisse égal à l’argent compté.
- Restauration réussie avant le lancement.

## Risques principaux
| Risque | Parade |
|---|---|
| 14 jours trop courts | Lots petits, ordre de report fixé |
| Erreur de caisse | Papier en parallèle pendant un mois |
| Perte de la base | Sauvegarde chiffrée chaque semaine, hors du serveur |
| Membres sans smartphone | L’équipe saisit pour eux, reçus recopiés sur papier |
| Fuite de données de mineurs | Minimisation, permissions côté serveur, purge à la déconnexion |

## Règles du projet (skills)
`offline-first`, `server-authority`, `money-integrity`, `minor-safety`, `plain-screen`, `sacred-restraint`, `i18n-always`, `small-batch`, `migration-safety`, `human-review` (authentification, caisse, mineurs, permissions).
