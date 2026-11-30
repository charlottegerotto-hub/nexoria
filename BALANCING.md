# BALANCING — Équilibrage de NEXORIA

Toutes les valeurs réglables sont dans [`src/game/config/balance.ts`](src/game/config/balance.ts) (combat, invocation, économie, progression, récompenses, difficulté), les héros dans [`src/game/data/heroes.ts`](src/game/data/heroes.ts) et les synergies dans [`src/game/data/synergies.ts`](src/game/data/synergies.ts). Le jeu et le simulateur lisent les mêmes fichiers : modifier un chiffre ne demande aucun changement du moteur.

## Lancer la simulation

```bash
npm run simulate                 # complet : 10 000 trajectoires par profil, 3 000 combats
npm run simulate -- --quick      # rapide : 500 trajectoires par profil
npm run simulate -- --combat-only
```

- Monte-Carlo **déterministe** (graines fixes) : même configuration ⇒ même rapport.
- Sorties : `balancing/output/simulation-report.json`, `economy-collection.csv`, `combat-heroes.csv`, `summary.md`, et la section générée ci-dessous.
- Les profils de joueurs sont des **hypothèses de conception**, pas des données réelles de rétention.

## Hypothèses actuelles

| Paramètre | Valeur |
|---|---|
| Taux d'invocation | Commun 45 % · Rare 30 % · Épique 18 % · Légendaire 6 % · Mythique 1 % |
| Garanties | Épique+ en 10 · Légendaire+ en 40 · Mythique en 100 (compteurs indépendants, la plus haute rareté prioritaire) |
| Vœu | 50 % sur la rareté du vœu, garanti après un échec |
| Coût | 150 Essence (×1) · 1 500 (×10) · 1 invocation gratuite par jour UTC |
| Doublons → fragments | 5 / 15 / 40 / 100 / 250 |
| Forge (fragments) | 60 / 160 / 400 / 900 / 1 800 |
| Résonance | coût 40 + 35 × niveau ; plafond = niveau de Gardien + 4 |
| Compensation de rareté (PV et attaque) | Commun ×1,05 · Rare ×1,04 · Épique ×1 · Légendaire ×0,95 · Mythique ×0,93 |
| Cosmétiques (puits d'Essence) | 6 cadres à 1 500 · cadre animé 6 000 · 2 thèmes de Portail à 3 000 · 1 cadre à 300 fragments |
| Combat | jauge ATB, énergie 100, `damageScale` 1,4, limite de temps 260 unités |

Profils simulés (probabilité de jouer un jour donné, combats/jour, Défi du jour, objectifs, expédition) :

| Profil | Joue | Combats | Défi | Objectifs | Expédition |
|---|---:|---:|---:|---:|---:|
| casual | 45 % | 3 | 60 % | 50 % | 10 % |
| regular | 85 % | 8 | 90 % | 85 % | 40 % |
| engaged | 100 % | 20 | 100 % | 100 % | 100 % |
| returning | comme regular, inactif des jours 10 à 39 | | | | |

Politique de dépense simulée : la Résonance juste au niveau nécessaire pour l'étape suivante, tout le reste en invocations ; le vœu (puis le héros manquant le moins cher) est forgé dès que possible ; une fois la collection complète, les cosmétiques sont achetés.

## Historique des réglages (session 1)

1. **Combats trop longs** (médiane 106 actions ≈ 64 s) → ajout de `damageScale` (1,4) : ≈ 80 actions.
2. **Assassins dominants** (Sélène 68 %, Faëlis 67 %, Nyx 63 %) → gabarit Assassin −8 % attaque, −4 pts critique ; actives réduites.
3. **Recouvrement trait/faction** : tous les Primordiaux étaient Élémentalistes et toutes les Chroniques Chronomanciens (double palier 4 automatique) → traits redistribués.
4. **Paliers 4 de faction trop forts** (mono-faction 83 %) → réduits ; reste ≈ 70 % (voir limites).
5. **Économie beaucoup trop généreuse** (collection complète en 6 jours pour un joueur régulier) → revenus divisés par 2 à 3, coût d'invocation 100 → 150, Forge doublée, bonus d'objectifs sans invocation gratuite.

## Historique des réglages (session 2)

6. **Paliers 4 de faction** rapprochés du palier 2 : à lui seul, le palier 4 ajoutait ≈ 15 points de victoire (sensibilité forte : +5 % d'attaque sur 4 héros ≈ +15 points). Mono-faction : 70 % → ≈ 51 % contre des équipes mixtes à 4 synergies.
7. **Mesure équitable de la rareté** : les listes d'équipes fixes ont été remplacées par (a) des équipes aléatoires et (b) les meilleures équipes trouvées par recherche (100 candidates par catégorie, évaluées contre les mêmes 30 adversaires). Elle a montré que les Communs/Rares étaient réellement plus faibles (≈ 17 %) ; ajout d'une **compensation de budget de statistiques** par rareté (les kits simples ont un peu plus de PV et d'attaque).
8. **12 nouveaux héros** (36 au total) réglés individuellement ; bug du simulateur corrigé (les équipes « mono-faction » alignaient plus de 5 héros quand une faction en comptait 6).
9. **Atelier des apparences** : puits d'Essence cosmétique, modélisé dans la simulation.

## Points ouverts

- **Joueurs très engagés** : malgré l'Atelier des apparences, l'Essence s'accumule après la collection complète (≈ 85 000 au jour 180). D'autres puits seront nécessaires (nouveaux héros, défis de maîtrise, cosmétiques saisonniers).
- **Sécheresses** : en fin de collection, de longues séries de jours sans nouveau héros sont fréquentes (il ne reste que les Mythiques) ; la Forge et le vœu la bornent.
- **Écarts restants** : héros entre ≈ 43 % et 60 % de victoires ; la sensibilité du combat aux petites variations de statistiques impose de relancer la simulation après chaque retouche.
- **Paliers de faction** : avec 6 héros par faction, un palier 5 (conforme à l'hypothèse 2/3/5 du cahier des charges) reste à concevoir et à équilibrer.

## Résultats de la dernière simulation

<!-- SIMULATION:START -->
_Généré par `npm run simulate` — 10 000 trajectoires par profil (40 000 au total), horizon 240 jours, 3000 combats. Profils = hypothèses, pas des données réelles._

### Combat (niveau 10, équipes aléatoires valides)

- Actions par combat : p10 60 · médiane 81 · p90 120 (≈ 49 s médian à ×1, 72 s p90)
- Taux d’égalité (limite de temps) : 0.0 %
- Équipes mono-faction (4+) : 62.0 % de victoires contre des équipes aléatoires, 51.0 % contre des équipes mixtes synergisées (≥ 4 synergies actives, ≤ 2 héros par faction)
- Rareté — équipes aléatoires Commun/Rare contre équipes aléatoires avec 2 Légendaires/Mythiques : 44.0 % de victoires ; meilleures équipes Commun/Rare contre meilleures équipes avec Légendaires (recherche, 150 combats) : 46.0 %
- Meilleure équipe Commun/Rare trouvée : for_vex, syl_mycelia, aby_nyx, pri_basalte, for_rivet
- Victoires selon le nombre de synergies actives : 0 → 33 % · 1 → 34 % · 2 → 45 % · 3+ → 53 %

| Faction (≥ 2 héros) | Équipes | Victoires |
|---|---:|---:|
| solariens | 1146 | 49.0 % |
| abyssaux | 1073 | 51.0 % |
| sylvains | 1081 | 53.0 % |
| forges | 1110 | 57.0 % |
| primordiaux | 1122 | 55.0 % |
| chroniques | 1132 | 52.0 % |

Héros — taux de victoire min/max : chr_ombline 43.0 % → syl_orm 60.0 % (détail : `balancing/output/combat-heroes.csv`).

### Économie & collection

| Profil | J1 | J7 | J14 | J30 | J90 | 1er Légendaire (médiane, j) | Héros choisi (médiane, j) | 1re faction complète à 4 (médiane, j) | Collection complète (médiane, j) | Doublons | Garantie Épique / Lég. / Myth. par tirage |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| casual | 9 | 11 | 16 | 22 | 32 | 8 | 27 | 11 | 168 | 86 % | 1.83 / 0.28 / 0.43 % |
| regular | 9 | 18 | 25 | 32 | 36 | 3 | 10 | 4 | 56 | 86 % | 1.84 / 0.28 / 0.43 % |
| engaged | 11 | 22 | 29 | 35 | 36 | 2 | 7 | 3 | 34 | 86 % | 1.84 / 0.29 / 0.42 % |
| returning | 9 | 18 | 21 | 21 | 36 | 3 | 40 | 4 | 86 | 86 % | 1.84 / 0.28 / 0.44 % |

| Profil | Essence non dépensée J30 / J180 (médiane) | Fragments J30 / J180 (médiane) | Résonance J30 (médiane) | Sécheresse > 7 jours joués | Héros forgés (moy.) |
|---|---:|---:|---:|---:|---:|
| casual | 79 / 156 | 213 / 439 | 11 | 96.0 % | 6.8 |
| regular | 71 / 15521 | 682 / 1284 | 19 | 76.0 % | 7 |
| engaged | 92 / 84633 | 612 / 1907 | 30 | 47.0 % | 6.82 |
| returning | 91 / 6386 | 210 / 1009 | 12 | 76.0 % | 6.96 |

Temps de calcul : 24.9 s.
<!-- SIMULATION:END -->
