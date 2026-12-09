# Piano Coach

Application de coach de piano à partir des vidéos YouTube de la chaîne Pianote.
Public : la mère du développeur, débutante, francophone, peu à l'aise avec l'informatique.

## Arborescence

```
Lancer Piano Coach.cmd    double-clic : serveur local + navigateur
.github/workflows/pages.yml  tests puis publication de app/ sur GitHub Pages
app/                      site statique (servi tel quel)
  index.html  css/style.css
  js/app.js               écrans, routeur par hash, DOM
  js/coach.js             logique pure du coach (aucun DOM, aucune horloge)
  js/lecteur.js           lecteur YouTube IFrame et sous-titres français
  js/clavier.js           flèches du clavier sur l'écran de lecture
  js/synchro.js           fusion des progrès, partagée avec le workflow n8n
  data/catalogue.json     GÉNÉRÉ par scripts/classer.js
  data/parcours.json      rédigé à la main
data/
  brut/collecte.json      GÉNÉRÉ par scripts/collecter.js
  brut/langues.json       GÉNÉRÉ par scripts/langues.js (voix françaises)
  overrides.json          corrections manuelles et titres français
  exclus.json             GÉNÉRÉ : vidéos écartées, avec la raison
scripts/                  collecter.js, regles.js, classer.js, langues.js, serveur.ps1, workflow.js, n8n.js
n8n/                      GÉNÉRÉ par scripts/workflow.js (sans code) ; piano-coach-sync.local.json (ignoré) : import avec les codes
codes.local.json          IGNORÉ par git : codes et liens personnels (maman, fils, test)
tests/                    node:test
```

## Commandes

- `npm test` : tous les tests
- `npm run classement` : reconstruit le catalogue (hors ligne)
- `npm run maj` : collecte (yt-dlp), classement et voix françaises
- `npm run langues` : voix françaises des nouvelles vidéos (yt-dlp) puis classement
- `npm run workflow` : régénère `n8n/piano-coach-sync.json`
- `npm run n8n -- <generer|tester|etat>` : fichiers locaux (codes et import n8n), test réel par le webhook, comptes de progrès
- Lancement : double-clic sur `Lancer Piano Coach.cmd`

## Règles

- Aucune dépendance npm, aucune étape de build.
- Ne jamais éditer `app/data/catalogue.json` : corriger dans `data/overrides.json` (cas isolé) ou
  `scripts/regles.js` (règle), et ajouter un cas de test à chaque correction de règle.
- Test d'abord : le test échoue, puis passe. Ne jamais affaiblir un test ou un seuil pour le faire passer.
- `app/data/parcours.json` ne référence que des vidéos du catalogue ; les consignes citent des
  minutages vérifiés sur les chapitres réels
  (`python -m yt_dlp --skip-download --print "%(chapters)j" URL`). Ne jamais inventer un identifiant.
- Chaque vidéo de niveau débutant a un `titreFr` dans les overrides.
- Collecte de métadonnées uniquement : aucun téléchargement de vidéo.
- `vf` vient de `scripts/langues.js`, jamais à la main.
- Sous-titres (API non documentée) : les pistes automatiques sont absentes de `tracklist` et la relecture
  `getOption` ne les confirme pas ; vérifier à l'image, pas au retour de l'API.
- Le port 8765 ne change jamais (la progression est liée à `http://localhost:8765`).
- `scripts/serveur.ps1` et le `.cmd` restent en ASCII pur (Windows PowerShell 5.1).
- Interface en français, au tutoiement, sans jargon ; jamais de rouge ni de message culpabilisant.
- Respecter `prefers-reduced-motion`.
- Profs : Pianote (anglais) et trois profs français, configurés dans `scripts/profs.js` ; seul Pianote
  est sélectionné par défaut. Classement français dans `scripts/regles-fr.js` (cas de test dans
  `tests/regles-fr.test.js` à chaque correction) ; filtres dans `app/js/filtres.js`.
- Collecte des profs français avec `youtube:lang=fr` (jamais pour Pianote), sinon les titres sont traduits.
- Éric Legaud : piano seulement, décidé sur le titre ; en cas de doute, exclure.
- Pas de sous-titres ni d'aide « sous-titres » pour les vidéos françaises.
- Retour à la version sans profs français : `sauvegardes/v1-avant-profs-francais.zip` (voir README).
- Aucun déploiement ni push GitHub sans demande explicite.
- Jamais de code utilisateur ni de secret dans le dépôt.
- `n8n/piano-coach-sync.json` est généré (`npm run workflow`), jamais édité à la main.
- Le bloc `<partage>` de `synchro.js` reste sans `import`/`export`.
- Toute modification de `fusionner` garde les tests de convergence.
- Synchro en `https` et sur `http://localhost:8765` ; sans code, aucune requête.
- Codes seulement dans `codes.local.json` (ignoré) et dans n8n ; le JSON du dépôt a `CODES = {}`.
- Aucun appel à l'API n8n (clé expirée) : le workflow s'importe à la main dans n8n (`generer`, puis Import from file).
- Push sur `main` = publication en ligne (GitHub Pages).
- Jamais d'en-tête CORS dans les nœuds Respond : n8n le pose (`allowedOrigins` du Webhook).
