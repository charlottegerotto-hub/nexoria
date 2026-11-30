# CHANGELOG

## [0.2.0] — 2026-11-30

### Ajouté
- 12 nouveaux héros (36 au total, 6 par faction) : Lumis, Vestalis, Sombrelune, Gorgath, Lianne, Brakk, Rivet, Volta, Basalte, Ondine, Varek, Ombline.
- Atelier des apparences : cadres d'avatar et thèmes du Portail achetables avec l'Essence ou des fragments, sans effet en combat.
- Sauvegarde v3 (migration depuis v2) ; succès « Archiviste des Échos » pour les 36 héros ; paliers de collection jusqu'à 36.
- Tests end-to-end Playwright (5 scénarios) ; tests unitaires portés à 74.

### Équilibrage
- Paliers 4 de faction rapprochés du palier 2 (mono-faction ≈ 51 % contre des équipes mixtes synergisées).
- Compensation de statistiques par rareté pour que la rareté ne décide pas du combat (mesurée par recherche d'équipes optimales).
- Simulateur : mesure de rareté équitable, achats cosmétiques modélisés, correction de la taille des équipes mono-faction.

### Corrigé
- Le garde-fou anti-double-clic pouvait figer le tutoriel quand on enchaînait vite les étapes.
- Date du Défi du jour affichée en toutes lettres ; code découpé en plusieurs fichiers (plus de bloc unique de 590 ko).

## [0.1.0] — 2026-11-30 — Premier MVP jouable

### Ajouté
- Moteur de combat déterministe (jauge de tour, énergie, 19 altérations, déclencheurs, invocations, résurrection, déplacement) et lecture animée avec ordres tactiques en direct, vitesse ×1/×2, résultat immédiat.
- 24 héros, 5 boss, 3 invocations, 6 factions, 7 traits, synergies à paliers.
- Modes Campagne (40 étapes), Expédition roguelite (20 Anomalies), Défi du jour avec score, archives et partage, Tour des Échos, Arène d'entraînement IA.
- Portail des Échos (taux, garanties 10/40/100, vœu, historique), Forge, Résonance, maîtrise, succès, objectifs du jour, piste hebdomadaire, calendrier, titres.
- Tutoriel guidé et option pour le passer.
- Sauvegarde IndexedDB versionnée (v2, migration depuis v1), copie de secours, récupération, export/import JSON, réinitialisation confirmée.
- Localisation fr-FR complète, descriptions générées depuis les données.
- PWA installable et hors ligne, icônes générées, sons et musique synthétisés, vibrations, options d'accessibilité.
- Simulateur d'équilibrage Monte-Carlo (40 000 trajectoires, 3 000 combats), tests unitaires (71) et e2e (5).

### Équilibrage
- Revenus d'Essence réduits, invocation à 150, Forge doublée (collection complète ≈ 38 jours pour un joueur régulier simulé).
- Combats raccourcis (`damageScale` 1,4), assassins affaiblis, traits redistribués, paliers 4 de faction réduits.

### Corrigé
- Le garde-fou anti-double-clic ignorait un clic dans les 350 ms suivant le chargement et bloquait un bouton différent réutilisé au même endroit.
- Les boucliers d'un ordre tactique étaient attribués à un héros dans les statistiques.
