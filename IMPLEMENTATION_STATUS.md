# IMPLEMENTATION_STATUS — NEXORIA : Les Échos du Néant

_Dernière mise à jour : 2026-11-30 (session 3)._

## État
MVP jouable et complet au sens du cahier des charges, à l'exception des points listés dans « Reste à faire ».

## Fait et vérifié
- Typage strict, ESLint, 74 tests unitaires/intégration, 5 tests e2e Playwright (mobile Pixel 7), build de production PWA.
- 36 héros (6 par faction), Atelier des apparences (sauvegarde v3), équilibrage refait (voir BALANCING.md, session 2).
- Parcours vérifié à la main dans un navigateur mobile : tutoriel complet, accueil, Défi du jour, combat avec ordre, résultat, persistance après rechargement.
- Simulation complète : 40 000 trajectoires (4 profils × 10 000, 240 jours) + 3 000 combats ; résultats dans BALANCING.md et `balancing/output/`.
- Déployé sur GitHub Pages (https://charlottegerotto-hub.github.io/nexoria/) par `.github/workflows/deploy.yml` à chaque envoi sur `main` ; vérifié en vue mobile (tutoriel, accueil, service worker).
- Documentation : README, GAME_DESIGN, ARCHITECTURE, BALANCING, ROADMAP (Capacitor, backlog, limites), CHANGELOG, ASSET_LICENSES, CLAUDE.md.

## Décisions d'architecture
Voir ARCHITECTURE.md. Résumé : logique pure dans `src/game`, déterminisme par graines, transactions pures + clés d'idempotence, sauvegarde versionnée IndexedDB avec secours, descriptions de compétences générées, CSS maison au lieu de Tailwind.

## Bugs connus
- Aucun bug bloquant connu. Points d'équilibrage ouverts dans BALANCING.md.

## Reste à faire (priorité)
1. Test sur appareils réels (iPhone Safari, Android modeste) et mesure de performance.
2. Palier 5 des synergies de faction.
3. Puits d'Essence supplémentaires pour les joueurs très engagés.

## Prochaine étape exacte
Tester sur appareils réels (iPhone Safari, Android modeste). Le code est versionné sur https://github.com/charlottegerotto-hub/nexoria (branche `main`).
