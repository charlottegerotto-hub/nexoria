# GAME DESIGN — NEXORIA : Les Échos du Néant

## 1. Vision

Collection de héros, composition tactique et défis renouvelés chaque jour, en sessions courtes. Le joueur doit penser « Et si j'essayais cette composition ? » plutôt que « Je dois farmer ». Facile à comprendre en une minute, riche après des semaines.

**Différenciation** : collection permanente + composition tactique + rencontres procédurales + améliorations roguelite temporaires + Défi du jour partagé, le tout sans énergie, sans paiement et hors connexion.

## 2. Univers

La **Fracture** a brisé Nexoria en mille dimensions. Dans les débris errent les **Échos** : souvenirs de civilisations, forces élémentaires, machines oubliées. Le joueur est **Gardien des Échos**. Le récit est distillé : trois écrans d'introduction, biographies, fragments d'histoire débloqués en campagne (étapes 3 et 6 de chaque chapitre), titres de boss.

Identité visuelle : silhouettes spectrales aux yeux lumineux (portraits SVG procéduraux), fond cosmique indigo, or pour l'action principale, une couleur et un glyphe par faction ; la rareté est montrée par la couleur **et** par le nombre de gemmes (accessibilité).

## 3. Factions (6 héros chacune)

| Faction | Thème | Jeu | Synergie 2 / 4 |
|---|---|---|---|
| Solariens ☀ | lumière, discipline | boucliers, soins | soins et boucliers renforcés / boucliers d'ouverture aux voisins |
| Abyssaux 👁 | néant, corruption | altérations, vol de vie, risque | vol de vie + dégâts contre cibles altérées |
| Sylvains 🍃 | forêt, évolution | régénération, poison, invocations | régénération permanente / poisons renforcés |
| Forgés ⚙ | machines, IA | armure, précision, énergie | défense + énergie de départ / critique d'équipe |
| Primordiaux 🔥 | éléments bruts | explosions, zone | attaque / compétences actives renforcées |
| Chroniques ⌛ | temps, probabilités | énergie, ordre des tours | vitesse / énergie de départ d'équipe |

**Traits transverses** (paliers 2 / 4, Invocateurs 2 / 3) : Gardiens, Arcanistes, Invocateurs, Exécuteurs, Alchimistes, Chronomanciens, Élémentalistes. Aucun trait ne recouvre entièrement une faction, pour que les équipes mixtes restent attractives.

## 4. Héros

Six rôles (Protecteur, Combattant, Assassin, Mage, Soutien, Contrôleur), cinq raretés. **La rareté ne fixe pas la puissance** : tous les héros d'un rôle partent du même gabarit de statistiques (± 10 %), et les kits simples reçoivent un léger bonus de PV et d'attaque (Commun ×1,05 … Mythique ×0,93) qui compense l'utilité des kits complexes ; la rareté reflète la difficulté d'obtention, la complexité du kit et le prestige visuel. La simulation vérifie que les meilleures équipes Commun/Rare tiennent tête aux meilleures équipes à Légendaires.

Chaque héros a un **passif** (déclencheur + effets, éventuellement des modificateurs permanents) et une **compétence active** (lancée automatiquement à 100 d'énergie). Les descriptions affichées sont **générées à partir des données**, elles ne peuvent donc pas mentir sur les chiffres.

Roster : voir [`src/game/data/heroes.ts`](src/game/data/heroes.ts). Starter : Auréon, Ignis, Nyx, Tic ; récompense de tutoriel : Séraphine Valdor (Épique, annoncée comme prédéfinie).

## 5. Combat

- Grille 2 × 3 par camp, 5 héros. La première ligne est ciblée en priorité ; les assassins visent la ligne arrière ; certains effets touchent une ligne, une colonne ou des voisins.
- Jauge de tour (ATB) : chaque unité agit selon sa vitesse. Attaque simple = +25 d'énergie (+ génération) ; être touché = +8.
- Effets composables : dégâts (multi-coups, conditions, ignorance d'armure, vol de vie), soins, boucliers (plafonnés à 60 % des PV max), altérations (poison cumulable ×5, brûlure −30 % soins, saignement, étourdissement, silence, provocation, vulnérabilité, baisses/hausses de stats, régénération, immunité, croissance, marque), énergie, jauge, purge, dissipation, invocation, résurrection, prolongation, déplacement.
- Garde-fous : profondeur de déclenchement limitée, plafonds par tour, verrou anti-réentrance, **ténacité** d'un tour après un contrôle (pas d'enchaînement d'étourdissements), limite de temps (égalité = défaite), plafond d'événements.
- **Ordres tactiques** : 2 ordres choisis parmi 5 avant le combat, chacun utilisable une fois (Assaut concentré, Bouclier d'urgence, Afflux d'énergie, Repli défensif, Cible prioritaire avec désignation). Le combat reste viable sans ordre.
- Vitesse ×1 / ×2 ; résultat immédiat pour les rencontres déjà vaincues et l'arène.
- Déterminisme total : même entrée + même graine = même combat. C'est ce qui permet d'insérer un ordre en direct (re-simulation, préfixe identique) et de partager un Défi du jour équitable.

## 6. Boucle de jeu

Découvrir → Invoquer → Collectionner → Composer → Combattre → Gagner → Améliorer → Expérimenter.

- **Court (1–5 min)** : récupérer les objectifs, invocation gratuite, Défi du jour.
- **Moyen (5–20 min)** : campagne, expédition, tour, ajustement des synergies.
- **Long (semaines)** : collection complète, maîtrise des factions, succès et titres, records.

## 7. Modes

- **Campagne** : 40 étapes, une par une ; étapes ordinaires générées depuis des gabarits validés (identiques pour tous), introduction et boss faits à la main ; un environnement par chapitre ; récompenses de première victoire uniques.
- **Expédition** : carte à embranchements (4 ou 8 couches + boss) ; combat, élite, trésor, marchand, halte, mystère. Les PV sont conservés entre les combats ; une **Anomalie** au choix (parmi 3, 4 le week-end) après chaque victoire ; éclats temporaires. Suspendable à tout moment (y compris pendant un combat : il est déterministe).
- **Défi du jour** : graine = date UTC. Équipe ennemie, 2 règles, objectif bonus, condition de victoire (élimination, champion, survie), sélection de 10 héros jouables au niveau standard 20 sans les posséder. Validation par simulation (au moins une équipe sonde gagne, pas toutes). Score : victoire + PV restants + rapidité + bonus. Tentatives illimitées, récompenses une fois par jour et par palier ; archives des 14 derniers jours sans récompense ; carte de partage.
- **Tour des Échos** : étages sans fin, contraintes tournantes (faction, rôle interdit, ordres interdits, règle), boss tous les 10, jalon tous les 5.
- **Arène d'entraînement** : 3 adversaires IA par manche, étiquetés « IA », jamais présentés comme des joueurs ; cote locale ; 5 victoires récompensées par jour. L'interface `ArenaOpponentSource` prépare un futur PvP asynchrone validé par serveur.

## 8. Invocation et acquisition

- Taux fixes 45 / 30 / 18 / 6 / 1 %, jamais modifiés selon le comportement, la dépense ou l'inactivité.
- Garanties indépendantes : Épique+ en 10, Légendaire+ en 40, Mythique en 100. Chaque compteur revient à zéro à l'obtention de sa rareté ou mieux ; en cas de déclenchements simultanés, la plus haute rareté l'emporte.
- **Vœu** : un héros Épique+ ; 50 % sur sa rareté, garanti après un échec.
- **Forge** : n'importe quel héros contre des fragments, sans hasard.
- Doublons → Fragments d'Écho ; un seul exemplaire suffit pour jouer un héros à plein potentiel.
- Résultats déterministes par sauvegarde et index de tirage : recharger ne relance pas un tirage.
- Aucune invocation payante.

## 9. Économie

Deux ressources dépensables : **Essence** (invocations, Résonance) et **Fragments d'Écho** (Forge). XP de Gardien et éclats d'expédition ne sont pas des monnaies permanentes. Toute récompense unique est protégée par une clé d'idempotence (pas de double réclamation, même après un changement d'heure de l'appareil).

**Résonance** : niveau partagé par tous les héros, plafonné par le niveau de Gardien + 4. Un héros obtenu aujourd'hui est immédiatement jouable.

**Atelier des apparences** : cadres d'avatar et thèmes du Portail achetables avec l'Essence (ou des fragments), purement décoratifs ; c'est le débouché de l'Essence une fois la collection avancée.

## 10. Rétention éthique

Une invocation gratuite par jour ; 3 objectifs du jour atteignables en jouant normalement ; piste hebdomadaire complétable en 4 ou 5 jours ; faction en résonance hebdomadaire (cycle de 6 semaines) ; week-end des Anomalies ; saisons purement cosmétiques. Pas d'énergie, pas de notification obligatoire, pas de minuteur trompeur, aucune perte liée à l'absence, aucun héros exclusif.

## 11. Premier lancement (objectif 5 minutes)

Intro (3 écrans) → nom → 4 Échos de départ → placement guidé → combat avec ordre suggéré → invocation de bienvenue prédéfinie → première synergie → présentation du Défi du jour. Déblocage progressif : Expédition après 1-3, Tour après 1-5, Arène après 1-8.

## 12. Monétisation future (non implémentée)

Cosmétiques uniquement (apparences, cadres, effets d'invocation, passe saisonnier cosmétique, pack de soutien). Jamais de puissance payante. Toute récompense aléatoire payante devrait être évaluée au regard des réglementations et des règles des boutiques avant implémentation.
