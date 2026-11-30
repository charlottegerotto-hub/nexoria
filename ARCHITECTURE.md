# ARCHITECTURE — NEXORIA

## Pile technique

React 19 · TypeScript strict · Vite 8 · Zustand · Dexie (IndexedDB) · vite-plugin-pwa (Workbox) · Vitest · Playwright · ESLint. CSS maison avec jetons de design (`src/styles/app.css`) — Tailwind n'a pas été retenu : l'interface de jeu est très spécifique et un fichier de jetons reste plus lisible. Aucune dépendance payante, aucun service externe.

## Arborescence

```
src/
  game/                  logique pure, sans React
    types.ts             types du domaine
    core/                rng.ts (Mulberry32 + hash), time.ts (jours/semaines UTC)
    config/balance.ts    TOUS les chiffres réglables
    data/                héros, synergies, factions, ordres, anomalies, règles
    combat/              engine.ts (simulateur), synergies.ts, types.ts
    summon/              invocation, garanties, vœu, Forge
    economy/             transactions, XP, Résonance, maîtrise
    procgen/             formations ennemies sous contraintes
    modes/               campaign, expedition, daily, tower, arena
    meta/                objectifs, succès, événements, déblocages, outcome.ts
    save/                schéma, défauts, migrations, validation, stockage
    analytics/           abstraction locale avec consentement
    team.ts              formation automatique, validation, codes d'équipe
  i18n/                  fr-FR (référence), en-US (squelette), describe.ts
  state/store.ts         Zustand : sauvegarde, navigation, état transitoire
  audio/audio.ts         sons et musique Web Audio
  ui/                    composants, écrans, hooks, battleFlow.ts, share.ts
scripts/                 simulate.ts, generate-icons.mjs
e2e/                     tests Playwright
```

## Principes

1. **Logique indépendante de l'interface** : `src/game` n'importe ni React ni le DOM. Il tourne dans Node (tests, simulateur).
2. **Données, pas de code spécifique** : un héros est une liste d'effets et de déclencheurs ; le moteur les interprète. Ajouter un héros ne demande en général aucun code.
3. **Transactions pures** : `(sauvegarde) => { ok, save } | { ok: false, reason }`. Le store applique le résultat d'un bloc et persiste. Pas de mutation partielle.
4. **Déterminisme** : toute aléa passe par `Rng` avec une graine explicite (combat, génération, invocations, défi du jour).
5. **Idempotence** : `claimedKeys` empêche les doubles réclamations (premières victoires, défi du jour, paliers, tutoriel).

## Moteur de combat

`BattleSimulator` (src/game/combat/engine.ts) :

- Construction des unités : statistiques de base × niveau × maîtrise, puis modificateurs (passif, synergies, règles, anomalies, événements).
- Boucle : prochaine unité = temps minimal pour remplir sa jauge (égalités : vitesse, camp joueur, emplacement). Début de tour : effets sur la durée, déclencheurs, étourdissement ; action ; fin de tour : décompte des statuts (un statut posé pendant le tour de son porteur n'est pas décompté immédiatement).
- `executeEffects` résout les cibles (`TargetSelector`), filtre par conditions, applique ; la cible `previous` enchaîne sur les cibles de l'effet précédent.
- Déclencheurs : profondeur max 4, plafonds par tour, verrou de réentrance, `oncePerBattle`.
- Sortie : `BattleResult` avec la liste d'événements, les statistiques par héros, les synergies actives.
- **Ordres en direct** : l'interface re-simule avec `orders: [{ orderId, atAction }]` ; le préfixe d'événements étant identique, la lecture continue sans saut (couvert par un test).

## Persistance

- `SaveStorage` : `IndexedDbStorage` (Dexie), `LocalStorageStorage`, `MemoryStorage` (tests). Point d'extension pour une sauvegarde cloud.
- Écriture différée de 250 ms, immédiate pour les transactions importantes, vidée sur `pagehide` / `visibilitychange`.
- Au chargement : migration → fusion avec les valeurs par défaut → nettoyage (héros inconnus retirés, ressources bornées, équipes vérifiées). Copie de secours de la dernière sauvegarde valide ; si la principale est corrompue, restauration de la copie, sinon nouvelle partie (la version corrompue est conservée à part).
- `SAVE_VERSION = 2` ; ajouter une migration dans `save/migrations.ts` à chaque changement de schéma.
- Les sauvegardes locales ne sont **pas** protégées contre une modification volontaire : tout mode compétitif devra être validé par un serveur.

## Interface

- Navigation : onglet courant + pile d'écrans dans le store ; le bouton retour du navigateur dépile.
- Écrans secondaires chargés à la demande (`React.lazy`) ; découpage en morceaux `react`, `dexie`, `i18n`.
- Combat : `BattleScreen` rejoue les événements par étapes (`turn` / `order`), recalcule l'état d'affichage par réduction, déclenche sons et vibrations ; `finishBattle` applique le résultat une seule fois.
- Accessibilité : cibles tactiles de 44 px minimum, libellés ARIA, rareté non codée par la seule couleur, `prefers-reduced-motion` + réglage manuel, effets allégés.

## Localisation

`t(clé, paramètres)` avec pluriels (`Intl.PluralRules`), formatage des nombres et dates via `Intl`, repli sur fr-FR. Aucune chaîne visible n'est écrite en dur dans les composants. Un test vérifie que toutes les clés utilisées par le code et par les données existent, et que les descriptions générées ne contiennent aucun trou.

## PWA

Manifeste (portrait, plein écran, icônes 192/512 + masquable + Apple), précache Workbox de tous les fichiers, démarrage hors ligne, détection de mise à jour avec bandeau « Mettre à jour », guide d'installation en français (Profil → Installer le jeu).

## Points d'extension

- `ArenaOpponentSource` → PvP asynchrone côté serveur.
- `SaveStorage` → sauvegarde cloud.
- `AnalyticsSink` → fournisseur d'analytique avec consentement.
- `Locale` + dictionnaires → autres langues.

## Qualité

- `npm test` : moteur, synergies, invocation et garanties (échantillons de 200 000 tirages), sauvegarde et migrations, récupération, objectifs, succès, intégration combat → récompenses, défi du jour (30 jours résolubles), expédition, tour, codes d'équipe, complétude de la localisation.
- `npm run test:e2e` : premier lancement et tutoriel complet, tutoriel passé + rechargement + invocation gratuite, navigation mobile sans défilement horizontal, Défi du jour de bout en bout, export/import et refus d'un fichier invalide.
