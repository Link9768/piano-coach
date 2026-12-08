// Flèches du clavier sur l'écran de lecture (aucun DOM).
export const PAS = 5; // comme dans le lecteur YouTube : le geste fait pareil où qu'on ait cliqué
const SAISIE = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function actionFleche(e) {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return 0;
  if (e.target && (SAISIE.has(e.target.tagName) || e.target.isContentEditable)) return 0;
  return e.key === 'ArrowLeft' ? -PAS : e.key === 'ArrowRight' ? PAS : 0;
}
