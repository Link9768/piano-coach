// Les professeurs : une chaîne YouTube chacun. Toujours l'identifiant de chaîne pour les profs français.
export const PROFS = [
  { id: 'pianote', nom: 'Pianote', langue: 'en', chaine: 'UC_DmCvOP5Q_eBMRDvqqRXjg',
    url: 'https://www.youtube.com/@PianoteOfficial', fichier: 'data/brut/collecte.json',
    min: { videos: 500, playlists: 10 } },
  { id: 'pianoenligne', nom: 'Piano en ligne', langue: 'fr', chaine: 'UC2fJkVzZK1WTy4JxwFzKSjQ',
    url: 'https://www.youtube.com/channel/UC2fJkVzZK1WTy4JxwFzKSjQ', fichier: 'data/brut/collecte-pianoenligne.json',
    min: { videos: 150, playlists: 8 } },
  { id: 'grandouvert', nom: 'Le Piano Grand Ouvert', langue: 'fr', chaine: 'UCHWcC8O3yl1YxbzjhVSB1XQ',
    url: 'https://www.youtube.com/channel/UCHWcC8O3yl1YxbzjhVSB1XQ', fichier: 'data/brut/collecte-grandouvert.json',
    min: { videos: 200, playlists: 15 } },
  { id: 'legaud', nom: 'Éric Legaud', langue: 'fr', chaine: 'UCx8mQU1dOemRUTPmrjs_Jaw',
    url: 'https://www.youtube.com/channel/UCx8mQU1dOemRUTPmrjs_Jaw', fichier: 'data/brut/collecte-legaud.json',
    min: { videos: 500, playlists: 15 }, pianoSeulement: true },
];
export const PROFS_FRANCAIS = PROFS.filter((p) => p.langue === 'fr').map((p) => p.id);
