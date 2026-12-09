# Piano Coach

## 1. Lancer l'application

Double-clic sur **`Lancer Piano Coach.cmd`**. Le navigateur s'ouvre sur `http://localhost:8765`.
Il faut une connexion internet (les vidéos viennent de YouTube).

Toujours utiliser le même navigateur et cette adresse : les progrès y sont enregistrés.
Le petit serveur reste actif en arrière-plan jusqu'à la fermeture de la session Windows.

Sur l'écran d'une vidéo, les flèches **← →** du clavier reculent ou avancent de **5 secondes**.
Les minutages orange des consignes sont cliquables.

Les sous-titres français se mettent tout seuls au démarrage (traduction automatique quand la vidéo n'a
pas de sous-titres français). Cela repose sur une fonction non documentée de YouTube : si elle cesse de
marcher, la marche à suivre reste affichée à côté de la vidéo. La voix, elle, ne peut pas être choisie
par l'application : la pastille « Voix française » indique les vidéos qui en proposent une.

## 2. Mettre à jour les vidéos

Il faut Node, Python et yt-dlp (`python -m pip install --user -U yt-dlp`).

```
npm run maj
npm test
```

`npm run maj` collecte les 4 profs (voir « Les profs »).

`npm run langues` (inclus dans `maj`) note les vidéos débutant et du parcours qui ont une voix française,
dans `data/brut/langues.json` (généré). Seules les vidéos nouvelles sont interrogées ; la première fois
prend environ 15 minutes. `node scripts/langues.js --tout` réinterroge tout.

La collecte prend plusieurs minutes. Après une mise à jour, `npm test` peut échouer :
- une vidéo du parcours a disparu : la remplacer dans `app/data/parcours.json` ;
- une nouvelle vidéo débutant n'a pas de titre français : l'ajouter dans `data/overrides.json` ;
- « Playlists inconnues » à l'écran : la déclarer dans `PLAYLISTS` (`scripts/regles.js`), ou dans
  `PLAYLISTS_FR` (`scripts/regles-fr.js`) pour un prof français.

## 3. Corriger un classement

Dans `data/overrides.json`, une ligne par vidéo (l'identifiant est la fin de l'adresse YouTube) :

```json
{
  "6ALzikh73zM": { "exclure": false, "type": "gammes", "niveau": "debutant", "titreFr": "La gamme de sol majeur" },
  "hjGl5pAWIQ4": { "exclure": true }
}
```

- `niveau` : `debutant`, `intermediaire`, `avance`
- `type` : `posture`, `lecture`, `rythme`, `gammes`, `arpeges`, `accords`, `technique`, `theorie`, `styles`, `morceaux`
- `exclure` : `true` retire la vidéo, `false` la force (par exemple une vidéo de moins de 2 minutes)

Puis `npm run classement` et `npm test`.

## 4. Sauvegarder et restaurer la progression

Sur l'écran « Ma séance », tout en bas : « Sauvegarder ou restaurer mes progrès ».
Le fichier téléchargé permet aussi de passer à un autre ordinateur.
« Restaurer une sauvegarde » **ajoute** les progrès du fichier à ceux déjà là : rien n'est effacé ni reculé.

## 5. Tests

`npm test`

## 6. En ligne

Voir « 9. Version en ligne et progrès partagés ».

## 7. Les profs

| Prof | Langue | Identifiant pour la collecte |
|---|---|---|
| Pianote | anglais | `pianote` |
| Piano en ligne | français | `pianoenligne` |
| Le Piano Grand Ouvert | français | `grandouvert` |
| Éric Legaud (piano seulement) | français | `legaud` |

Sur l'écran « Les vidéos », le groupe « Tes professeurs » permet d'en choisir un ou plusieurs. À chaque
ouverture, seul Pianote est choisi. À plusieurs, les vidéos alternent d'un prof à l'autre. Les vidéos
françaises n'ont pas de sous-titres ; sous une vidéo Pianote, « Le même sujet en français » en propose.

```
node scripts/collecter.js                  les 4 profs
node scripts/collecter.js legaud           un seul (ou plusieurs, séparés par des espaces)
npm run classement
```

## 8. Revenir à la version d'avant

La version d'avant l'ajout des profs français est dans `sauvegardes/v1-avant-profs-francais.zip`.
Les progrès ne sont pas dans ce fichier : ils restent dans le navigateur et sont conservés.

1. Fermer l'onglet Piano Coach.
2. Ouvrir PowerShell dans le dossier de l'application, puis copier :
   ```powershell
   $v2 = "sauvegardes\v2-profs-francais-$(Get-Date -Format yyyyMMdd-HHmm).zip"
   Compress-Archive -Path app,data,scripts,tests,CLAUDE.md,README.md,package.json,.gitignore,'Lancer Piano Coach.cmd' -DestinationPath $v2
   Remove-Item -Recurse -Force app,data,scripts,tests
   Expand-Archive -Path sauvegardes\v1-avant-profs-francais.zip -DestinationPath . -Force
   npm test
   ```
3. Rouvrir avec `Lancer Piano Coach.cmd` (le petit serveur sert les fichiers sans cache : rien d'autre à faire).

La première commande garde une copie de la version avec les profs français, pour pouvoir y revenir de la
même façon (en remplaçant le nom du zip). Les vidéos françaises vues ou mises en favori restent notées
dans le navigateur : la version d'avant les ignore simplement, et elles réapparaissent si on revient à la
nouvelle version.

## 9. Version en ligne et progrès partagés

Lien : `https://link9768.github.io/piano-coach/`. Le site est hébergé par GitHub Pages ; la synchro passe
par un workflow n8n que le navigateur appelle directement.

- **Liens personnels** : `npm run n8n -- generer` crée `codes.local.json` (un lien par personne, à envoyer par
  SMS) et `n8n/piano-coach-sync.local.json` (le workflow avec les codes). Ces deux fichiers sont ignorés par
  git : ne jamais les commiter. Relancer la commande ne change aucun code existant.
- **Workflow** : dans n8n, **Workflows** > **Import from file…** > `n8n/piano-coach-sync.local.json`, puis
  **Publish**. Il crée lui-même sa table `pianocoach_progres` au premier appel.
- **Tester** : `npm run n8n -- tester` fait un vrai aller-retour par le webhook public avec le code « test »
  (les progrès de maman et du fils ne sont jamais touchés). `npm run n8n -- etat` affiche des comptes seulement.
- **Mettre à jour le site** : `npm test`, puis push sur `main` : Pages republie en 1 à 2 minutes (cache jusqu'à
  10 minutes).
- **Changer un code** : supprimer l'entrée dans `codes.local.json`, relancer `generer`, réimporter le workflow
  (remplace l'ancien), renvoyer le nouveau lien. Les progrès sont gardés (ils suivent la personne, pas le code).
- **Couper la synchro** : désactiver le workflow dans n8n. Les appareils gardent leurs progrès et resynchronisent
  au retour.
- **Progression de `localhost`** : ouvrir le `lienLocal` de la personne : les progrès sont fusionnés puis
  visibles sur le site.
- Le workflow du dépôt `n8n/piano-coach-sync.json` (généré par `npm run workflow`) ne contient aucun code.
- La version d'avant est dans `sauvegardes/v3-avant-pages.zip` (procédure du § 8) ; celle d'avant la synchro
  dans `sauvegardes/v2-avant-synchro.zip`.
