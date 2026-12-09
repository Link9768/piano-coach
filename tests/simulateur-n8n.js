// Mini moteur : exécute le JSON du workflow sans n8n.
// base = { tables: { nom: { id, name } }, lignes: [ { personne, etat } ] } : une seule table de lignes, celle du workflow.
const VERSIONS = { webhook: 2, code: 2, if: 2, dataTable: 1, respondToWebhook: 1.1 };
const NOM_TABLE = 'pianocoach_progres';

export const baseVide = () => ({ tables: {}, lignes: [] });

export function simuler(workflow, corps, base = baseVide()) {
  const sorties = new Map();
  const $ = (nom) => {
    if (!sorties.has(nom)) throw new Error(`nœud non exécuté : ${nom}`);
    return { first: () => sorties.get(nom)[0] };
  };
  const evaluer = (valeur, $json) => {
    if (typeof valeur !== 'string' || !valeur.startsWith('=')) return valeur;
    const trouve = /^=\{\{([\s\S]*)\}\}$/.exec(valeur);
    if (!trouve) throw new Error(`expression non prévue : ${valeur}`);
    return new Function('$json', '$', `return (${trouve[1]})`)($json, $);
  };
  const resultat = { statut: null, corps: null, base, ecritures: 0, suppressions: 0, creations: 0, chemin: [] };

  const tete = workflow.nodes.find((n) => n.type === 'n8n-nodes-base.webhook');
  if (!tete || (tete.parameters.authentication ?? 'none') !== 'none') throw new Error('webhook non prévu');
  let noeud = tete;
  let entree = [{ json: { body: corps } }];
  while (noeud) {
    const type = noeud.type.replace('n8n-nodes-base.', '');
    if (VERSIONS[type] !== noeud.typeVersion) throw new Error(`type ou version non prévus : ${noeud.type} ${noeud.typeVersion}`);
    const p = noeud.parameters;
    const $json = entree[0].json;
    let sortie = entree;
    let branche = 0;

    if (type === 'code') {
      const $input = { first: () => entree[0] };
      sortie = new Function('$input', '$', p.jsCode)($input, $);
    } else if (type === 'if') {
      const vrai = p.conditions.conditions.every((c) => {
        if (c.operator.type !== 'boolean' || c.operator.operation !== 'true') throw new Error('condition non prévue');
        return evaluer(c.leftValue, $json) === true;
      });
      branche = vrai ? 0 : 1;
    } else if (type === 'dataTable') {
      sortie = executerTable(p, $json);
      if (!sortie.length && noeud.alwaysOutputData) sortie = [{ json: {} }];
    } else if (type === 'respondToWebhook') {
      resultat.statut = evaluer(p.options.responseCode, $json);
      resultat.corps = JSON.parse(JSON.stringify(evaluer(p.responseBody, $json)));
    }

    sorties.set(noeud.name, sortie);
    resultat.chemin.push(noeud.name);
    if (!sortie.length) break;
    const suivant = workflow.connections[noeud.name]?.main[branche]?.[0]?.node;
    noeud = suivant && workflow.nodes.find((n) => n.name === suivant);
    entree = sortie;
  }
  return resultat;

  function executerTable(p, $json) {
    if (p.resource === 'table') {
      if (p.operation !== 'create' || p.tableName !== NOM_TABLE || p.options?.createIfNotExists !== true) throw new Error('table non prévue');
      const colonnes = p.columns.column.map((c) => `${c.name}:${c.type}`).join();
      if (colonnes !== 'personne:string,etat:string') throw new Error('colonnes non prévues');
      if (!base.tables[p.tableName]) {
        base.tables[p.tableName] = { id: 't1', name: p.tableName };
        resultat.creations++;
      }
      return [{ json: { ...base.tables[p.tableName] } }];
    }
    if (p.resource !== 'row') throw new Error(`ressource non prévue : ${p.resource}`);
    const id = p.dataTableId;
    if (id.mode !== 'id' || evaluer(id.value, $json) !== base.tables[NOM_TABLE]?.id) throw new Error('table non prévue');
    if (p.matchType !== 'allConditions' || !p.filters?.conditions?.length) throw new Error('filtre non prévu');
    const lignes = base.lignes.filter((ligne) => p.filters.conditions.every((c) => {
      if (c.condition !== 'eq') throw new Error('filtre non prévu');
      return ligne[c.keyName] === evaluer(c.keyValue, $json);
    }));
    const valeurs = () => Object.fromEntries(Object.entries(p.columns.value).map(([k, v]) => [k, evaluer(v, $json)]));
    if (p.operation === 'get') {
      return lignes.slice(0, p.limit).map((ligne) => ({ json: { ...ligne } }));
    }
    if (p.operation === 'upsert') {
      resultat.ecritures++;
      if (lignes.length) lignes.forEach((ligne) => Object.assign(ligne, valeurs()));
      else base.lignes.push(valeurs());
      return [{ json: { ...valeurs() } }];
    }
    if (p.operation === 'deleteRows') {
      resultat.suppressions++;
      base.lignes = base.lignes.filter((ligne) => !lignes.includes(ligne));
      return lignes.map((ligne) => ({ json: { ...ligne } }));
    }
    throw new Error(`opération non prévue : ${p.operation}`);
  }
}
