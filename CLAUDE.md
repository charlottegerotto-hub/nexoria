# CLAUDE.md — consignes permanentes du projet NEXORIA

## Produit
- Jeu mobile d'abord (portrait, 390 × 844, dès 320 px), **en français** (fr-FR) pour tout ce que voit le joueur, gratuit, hors ligne, PWA installable, sans budget ni serveur obligatoire.
- Propriété intellectuelle originale : ne jamais reproduire noms, personnages, visuels ou sons de jeux existants.
- Éthique : taux d'invocation fixes et affichés, aucune manipulation selon le comportement, pas d'énergie, pas de minuteur trompeur, pas de perte liée à l'absence, adversaires IA toujours signalés, aucune activité de joueurs inventée, aucune donnée analytique fabriquée.
- La rareté ne doit pas déterminer la puissance.

## Règles de code
- `src/game/**` reste pur : pas d'import React ni DOM ; transactions `(save) => TxResult`.
- Tout aléa passe par `Rng` avec une graine explicite (déterminisme obligatoire).
- Tous les chiffres réglables vont dans `src/game/config/balance.ts` ; relancer `npm run simulate` après un changement et mettre à jour BALANCING.md.
- Un nouvel effet de compétence = un cas dans `EffectDef` + `applyEffect` + une phrase dans `i18n/describe.ts` et `fr-desc.ts` + un test.
- Récompense unique = clé d'idempotence dans `claimedKeys`.
- Changement du schéma de sauvegarde = incrémenter `SAVE_VERSION` + migration + test.
- TypeScript strict, ESLint propre, pas de TODO à la place d'une fonctionnalité, pas de bouton décoratif.

## Localisation
- Aucune chaîne visible en dur dans les composants : `t('clé')`. Ajouter la clé dans `src/i18n/fr-*.ts`.
- Français naturel, typographie française (apostrophe ’, espaces via `Intl`), **pas d'écriture inclusive avec point médian**.
- Les descriptions de compétences sont générées depuis les données : ne pas les écrire à la main.

## Vérifications avant de livrer
`npx tsc -b --noEmit` · `npm run lint` · `npm test` · `npm run build` · `npm run test:e2e` (Chromium installé via `npx playwright install chromium`).

## Reprise de travail
Lire `IMPLEMENTATION_STATUS.md` (état, décisions, prochaine étape) avant toute modification, et le mettre à jour en fin de session.
