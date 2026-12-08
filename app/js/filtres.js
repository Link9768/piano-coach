// Choix des professeurs : fonctions pures, sans DOM.

// Retire les profs « ids » s'ils sont tous choisis, sinon les ajoute. Jamais de sélection vide.
export function basculerProfs(selection, ids, ordre) {
  const retirer = ids.every((id) => selection.includes(id));
  const voulus = retirer
    ? selection.filter((id) => !ids.includes(id))
    : [...selection, ...ids];
  return voulus.length ? ordre.filter((id) => voulus.includes(id)) : selection;
}

// Une vidéo de chaque prof à tour de rôle, en gardant l'ordre de la liste pour chacun.
export function entrelacer(videos) {
  const parProf = new Map();
  for (const v of videos) {
    const prof = v.prof ?? 'pianote';
    if (!parProf.has(prof)) parProf.set(prof, []);
    parProf.get(prof).push(v);
  }
  const files = [...parProf.values()];
  const resultat = [];
  for (let i = 0; resultat.length < videos.length; i++) {
    for (const file of files) if (i < file.length) resultat.push(file[i]);
  }
  return resultat;
}
