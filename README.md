# NEXORIA — Les Échos du Néant

Jeu mobile original en français : **collection de héros × auto-battler tactique × roguelite**. Progressive Web App installable, jouable hors connexion, gratuite, sans publicité, sans paiement et sans serveur.

> Rassemblez des Échos, composez une équipe de cinq sur une grille 2 × 3, exploitez les synergies de faction et de trait, donnez des ordres tactiques au bon moment, et revenez chaque jour pour le Défi du jour, identique pour tout le monde.

## Contenu

- 36 héros originaux (6 factions × 6), 5 boss, 3 invocations ; 7 traits transverses.
- Modes : Campagne (5 chapitres × 8 étapes), Expédition roguelite (courte / standard, Anomalies, marchand, haltes, mystères), Défi du jour déterministe avec score et archives, Tour des Échos sans fin, Arène d'entraînement contre des équipes IA clairement signalées.
- Portail des Échos : taux affichés, garanties 10 / 40 / 100, vœu, historique ; doublons convertis en Fragments d'Écho ; Forge pour obtenir le héros de son choix.
- Résonance (niveau partagé par tous les héros), maîtrise par héros, succès, objectifs du jour, piste hebdomadaire, calendrier d'événements, titres, Atelier des apparences (cadres et thèmes cosmétiques).
- Tutoriel de 2 à 3 minutes (avec option « Je connais déjà le jeu »).
- Sauvegarde locale versionnée (IndexedDB), export/import JSON, copie de secours, récupération d'une sauvegarde corrompue.
- Sons et musique synthétisés, vibrations, animations réduites, effets allégés.

## Démarrer

Prérequis : Node.js 20 ou plus récent.

```bash
npm install
```

```bash
npm run dev
```

Puis ouvrir http://localhost:5173 (idéalement en vue mobile).

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Vérification TypeScript + build de production dans `dist/` |
| `npm run preview` | Sert le build de production |
| `npm run typecheck` | Vérification TypeScript seule |
| `npm run lint` | ESLint |
| `npm test` | Tests unitaires et d'intégration (Vitest) |
| `npm run test:e2e` | Tests de bout en bout (Playwright, profil Pixel 7) |
| `npm run simulate` | Simulation d'équilibrage (voir [BALANCING.md](BALANCING.md)) |
| `npm run icons` | Régénère les icônes PWA |

Pour les tests e2e, installer une fois le navigateur : `npx playwright install chromium`.

## Hébergement gratuit

Le build est un site statique (`dist/`) avec des chemins relatifs (`base: './'`) : il fonctionne à la racine d'un domaine comme dans un sous-dossier.

- **Cloudflare Pages / Netlify** : commande de build `npm run build`, dossier de sortie `dist`.
- **GitHub Pages** (en place) : le workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) vérifie (lint, tests), construit et publie le jeu à chaque envoi sur `main`. Version en ligne : https://charlottegerotto-hub.github.io/nexoria/
- **Vercel** : préréglage « Vite », sortie `dist`.

HTTPS est nécessaire pour le service worker et l'installation (tous ces hébergeurs le fournissent). Aucun backend ni variable d'environnement n'est requis.

## Documentation

- [GAME_DESIGN.md](GAME_DESIGN.md) — conception du jeu
- [ARCHITECTURE.md](ARCHITECTURE.md) — architecture technique
- [BALANCING.md](BALANCING.md) — équilibrage et résultats de simulation
- [ROADMAP.md](ROADMAP.md) — feuille de route, Android/iOS, backlog, limites connues
- [CHANGELOG.md](CHANGELOG.md) — historique des versions
- [ASSET_LICENSES.md](ASSET_LICENSES.md) — licences des ressources
- [CLAUDE.md](CLAUDE.md) — consignes permanentes du projet
- [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) — état d'avancement

## Important

La progression est enregistrée dans le navigateur de l'appareil. Effacer les données du site la supprime : utilisez l'export de sauvegarde (Profil → Sauvegarde).
