# ROADMAP — NEXORIA

## Version actuelle : 0.2.0 (MVP jouable)

Voir [CHANGELOG.md](CHANGELOG.md).

## Limites connues

- **Équilibrage** : héros entre ≈ 43 % et 60 % de victoires simulées ; voir [BALANCING.md](BALANCING.md).
- **Inflation après collection complète** : l'Atelier des apparences absorbe ≈ 21 000 Essence, insuffisant pour les joueurs très engagés.
- **Synergies de faction** : paliers 2 et 4 seulement (pas de palier 5) malgré 6 héros par faction.
- **Sauvegarde locale uniquement** : perdue si les données du navigateur sont effacées (export manuel disponible) ; non protégée contre la triche (sans importance hors ligne, bloquant pour un mode compétitif).
- **Pas de classement ni de PvP réel** : l'Arène est un entraînement contre l'IA.
- **Combat** : pas d'animation de projectile ni d'illustration détaillée ; portraits procéduraux.
- **Analytique** : stockage local avec consentement, aucun envoi ; les indicateurs de rétention (J1/J7/J14/J30) sont définis mais ne peuvent pas être mesurés sans serveur.
- **Langues** : fr-FR complet ; en-US n'est qu'un squelette, non proposé dans les paramètres.
- **Tests e2e** : un seul profil d'appareil (Pixel 7, Chromium) ; Safari iOS non automatisé.

## Backlog priorisé

**P0 — avant publication large**
1. Test manuel sur iPhone (Safari) et Android bas de gamme ; mesure de performance réelle (FPS, mémoire).
2. Palier 5 des synergies de faction et nouvel équilibrage.
3. Puits d'Essence supplémentaires pour les joueurs très engagés (défis de maîtrise, cosmétiques saisonniers).

**P1 — contenu**
4. Expédition « étendue », événements mystère supplémentaires, nouvelles Anomalies.
5. Défi hebdomadaire et calendrier d'événements de saison.
6. Illustrations plus riches (variantes de portraits, apparences cosmétiques).

**P2 — fonctions en ligne (nécessitent un serveur, à budget nul : Cloudflare Workers / Supabase en offre gratuite)**
7. Classement du Défi du jour (scores validés par re-simulation côté serveur, possible grâce au déterminisme).
8. Sauvegarde cloud optionnelle.
9. PvP asynchrone (équipes de défense) via `ArenaOpponentSource`, toujours étiqueté.
10. Amis, guildes, défis communautaires.

**P3 — monétisation optionnelle, cosmétique uniquement** (après évaluation réglementaire).

## Android et iOS (Capacitor)

Le projet est prêt pour Capacitor : build statique, chemins relatifs, aucune dépendance à un serveur.

1. `npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios`
2. `npx cap init Nexoria com.example.nexoria --web-dir dist`
3. `npm run build && npx cap add android && npx cap add ios`
4. `npx cap sync` après chaque build, puis ouvrir Android Studio (`npx cap open android`) ou Xcode (`npx cap open ios`).
5. À adapter : désactiver le service worker dans l'app native (les fichiers sont déjà locaux) ; remplacer `navigator.vibrate` par `@capacitor/haptics` ; partage via `@capacitor/share` ; stockage : IndexedDB fonctionne dans les WebViews, envisager `@capacitor/preferences` pour une copie de secours ; marges de sécurité déjà gérées par `env(safe-area-inset-*)` ; icônes et écran de démarrage via `@capacitor/assets`.
6. Publication : comptes développeur (Google Play 25 $ une fois, Apple 99 $/an) — hors budget initial, donc non requis pour la première sortie en PWA.
