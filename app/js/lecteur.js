// Enveloppe du lecteur officiel YouTube (API IFrame).

let api = null;

function chargerApi() {
  api ??= new Promise((ok, ko) => {
    window.onYouTubeIframeAPIReady = () => ok(window.YT);
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      api = null;
      script.remove();
      ko(new Error('API YouTube inaccessible'));
    };
    document.head.append(script);
  });
  return api;
}

const estFrancaise = (piste) => /^fr(-|$)/.test(piste?.languageCode ?? '');
// les pistes automatiques n'apparaissent jamais dans la liste du lecteur ; Pianote parle anglais
const ANGLAIS_AUTO = [{ languageCode: 'en', kind: 'asr' }];

export function choisirPiste(pistes, traductions) {
  if (!pistes?.length) return null;
  const francaise = pistes.find(estFrancaise);
  if (francaise) return francaise;
  const source = pistes.find((p) => p.kind !== 'asr') ?? pistes[0];
  const francais = traductions?.find((t) => t.languageCode === 'fr') ?? { languageCode: 'fr' };
  return { ...source, translationLanguage: francais };
}

export function optionsLecteur({ sousTitres, origin }) {
  return {
    ...(sousTitres ? { cc_load_policy: 1, cc_lang_pref: 'fr' } : {}),
    hl: 'fr', rel: 0, playsinline: 1, origin,
  };
}

// surFrancais(confirme) : confirme vaut false quand la traduction est demandée sans que le lecteur la confirme
// sousTitres : false pour les profs qui parlent français
export function ouvrir(conteneur, videoId, { sousTitres = true, surFrancais, surVitesse } = {}) {
  let lecteur = null;
  let pret = false;
  let detruit = false;
  let lance = false;
  let sousTitresFaits = false;
  let attentes = 0;
  const minuteries = [];
  const cible = document.createElement('div');
  conteneur.append(cible);

  const message = (texte) => {
    conteneur.innerHTML = `<div class="lecteur-erreur"><p>${texte}</p>
      <a class="bouton primaire" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}">Regarder sur YouTube</a></div>`;
  };

  // Une seule fois par vidéo (si on coupe les sous-titres, ils restent coupés).
  // setOption et getOption sur les sous-titres ne sont pas documentés : tout échec est ignoré.
  const activerSousTitres = () => {
    if (!sousTitres || detruit || sousTitresFaits || !lance) return;
    try {
      const active = lecteur.getOption('captions', 'track');
      if (estFrancaise(active)) {
        sousTitresFaits = true;
        surFrancais?.(true);
        return;
      }
      const liste = lecteur.getOption('captions', 'tracklist');
      const traductions = lecteur.getOption('captions', 'translationLanguages');
      if (!liste?.length && !traductions?.length) { // module pas encore chargé : on réessaie un peu
        if (++attentes <= 10) minuteries.push(setTimeout(activerSousTitres, 1000));
        return;
      }
      sousTitresFaits = true;
      lecteur.setOption('captions', 'track', choisirPiste(liste?.length ? liste : ANGLAIS_AUTO, traductions));
      minuteries.push(setTimeout(() => {
        try {
          const lue = lecteur.getOption('captions', 'track');
          surFrancais?.(estFrancaise(lue) || lue?.translationLanguage?.languageCode === 'fr');
        } catch { /* l'aide manuelle reste disponible */ }
      }, 1500));
    } catch { /* l'aide manuelle reste disponible */ }
  };

  chargerApi().then((YT) => {
    if (detruit) return;
    lecteur = new YT.Player(cible, {
      videoId,
      playerVars: optionsLecteur({ sousTitres, origin: location.origin }),
      events: {
        onReady: () => { pret = true; },
        onApiChange: activerSousTitres,
        onStateChange: (e) => {
          if (e.data !== 1 || lance) return;
          lance = true;
          // laisse à YouTube le temps de poser sa propre piste avant de choisir
          minuteries.push(setTimeout(activerSousTitres, 1000));
        },
        onPlaybackRateChange: (e) => surVitesse?.(e.data),
        onError: () => {
          pret = false;
          message('Cette vidéo ne peut pas s’afficher ici.');
        },
      },
    });
  }).catch(() => { if (!detruit) message('Vérifie ta connexion internet.'); });

  // les actions renvoient false tant que la vidéo n'est pas prête
  return {
    vitesse(valeur) {
      if (pret) lecteur.setPlaybackRate(valeur);
      return pret;
    },
    deplacer(secondes) {
      if (pret) {
        const fin = lecteur.getDuration() - 1; // ne pas faire finir la vidéo
        const voulu = lecteur.getCurrentTime() + secondes;
        lecteur.seekTo(Math.max(0, fin > 0 ? Math.min(voulu, fin) : voulu), true);
      }
      return pret;
    },
    allerA(secondes) {
      if (pret) {
        lecteur.seekTo(secondes, true);
        lecteur.playVideo();
      }
      return pret;
    },
    detruire() {
      detruit = true;
      pret = false;
      minuteries.forEach(clearTimeout);
      lecteur?.destroy();
    },
  };
}
