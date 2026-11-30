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
