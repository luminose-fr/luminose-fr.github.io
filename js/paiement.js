// Payer : une séance par le lien reçu, une journée par carte — les deux chez Stancer.
//
// Les deux pages parlent à l'API de gestion (data-api : site.api_origine, celle de
// la production par défaut), et à elle seule — plus aucun webhook Make. Le montant
// n'est jamais envoyé d'ici : celui d'une séance est fixé par Florent dans gestion,
// celui d'une journée est le prix de l'évènement, lu par gestion.
//
// Payer une séance (payer-seance.html, data-paiement="seance") :
// - le lien de l'e-mail porte un jeton après le « # » (#paiement=…) : il est lu, puis
//   retiré aussitôt de l'adresse, et ne voyage que dans le corps des requêtes ;
// - POST /v1/paiement-seance : le libellé, le montant, et l'adresse de Stancer quand
//   le paiement y est créé (« en_preparation » tant qu'il ne l'est pas : on redemande) ;
// - au retour de Stancer (?retour=stancer#paiement=…), POST /v1/paiement-seance/etat
//   jusqu'à ce que gestion ait vérifié le paiement chez Stancer.
//
// Payer une séance juste après l'avoir réservée (data-paiement="reservation", 22/12/2026) : le
// récapitulatif du rendez-vous porte le paiement (_includes/reservation/paiement-ici.html) ;
// js/reservation.js l'ouvre par window.LuminosePaiement. Reçu, il se dit sur payer-seance.html.
//
// S'inscrire à une journée et la payer (inscription-etape-2.html, data-paiement="inscription") :
// - l'évènement et l'identité viennent de l'étape 1, gardés dans l'onglet
//   (sessionStorage) le temps de passer d'une page à l'autre — jamais dans l'adresse ;
// - POST /v1/inscriptions : la place est gardée, la réponse porte le montant et
//   l'adresse du paiement chez Stancer ;
// - après le paiement, POST /v1/inscriptions/etat jusqu'à « recu », puis l'étape 3.
//   Au retour d'une page Stancer ouverte en entier : ?retour=stancer#inscription=…
// - le règlement se choisit au récapitulatif (24/12/2026) : par carte, le paiement s'ouvre
//   sur la même page ; par virement, la place est gardée et les coordonnées bancaires partent
//   par e-mail. Par carte et pas encore payée, l'inscription peut passer au virement
//   (POST /v1/inscriptions/reglement). Un stage offert n'a pas de règlement, gestion répond « aucun » ;
// - un lien de paiement part dans les e-mails d'une inscription pas encore payée ;
// - ce lien (#paiement=<jeton>) rouvre la page sur le paiement, sans redemander les
//   coordonnées : POST /v1/inscriptions/paiement. Après un paiement manqué, « Réessayer »
//   rappelle la même adresse avec la référence que la page tient déjà.
//
// Sur ordinateur, la page de Stancer s'affiche DANS la page (une fenêtre intégrée) : la
// carte se tape sans quitter le site. Sur téléphone, elle s'ouvre en plein écran et ramène
// ici. Le lien vers la page de Stancer reste en repli, toujours visible.
//
// Une panne (pas de réponse, ou une réponse inattendue) dit d'appeler Florent : la
// page ne devine rien.
(function () {
  'use strict';

  var racine = document.querySelector('[data-paiement]');
  if (!racine) return;
  var API = (racine.dataset.api || 'https://api.luminose.fr').replace(/\/$/, '');

  function $(selecteur) { return racine.querySelector(selecteur); }

  // ——— La mesure (Mixpanel), comme les étapes des parcours (js/reservation.js) ———
  // Par la fonction de mesure du site (App._mesurer, js/luminose.js), qui nettoie les
  // adresses et ne part qu'en production. Trois évènements : « Inscription envoyée » (la
  // place gardée par gestion), « Paiement commencé » (la page de Stancer ouverte),
  // « Paiement abouti » (le paiement vérifié par gestion). Ce qui part : le parcours
  // (paiement : une séance ; inscription : un stage ; oracle : la commande de l'Oracle) et
  // le mode de l'inscription (carte, virement, aucun). « Paiement par carte — après la
  // réservation » : le paiement ouvert tout droit après un rendez-vous réservé (16/12/2026). Jamais un montant, un libellé, un
  // nom, une date, un jeton ni une référence.
  var PARCOURS = { seance: 'paiement', inscription: 'inscription', oracle: 'oracle', reservation: 'paiement' };
  var parcoursMesure = PARCOURS[racine.dataset.paiement] || 'paiement';
  function mesurer(nom, proprietes) {
    var tout = { parcours: parcoursMesure };
    Object.keys(proprietes || {}).forEach(function (cle) { tout[cle] = proprietes[cle]; });
    function envoyer() {
      try { if (window.App && typeof window.App._mesurer === 'function') window.App._mesurer(nom, tout); } catch (e) { /* la mesure ne gêne jamais le paiement */ }
    }
    // Ce script peut tourner avant le démarrage de js/luminose.js : on l'attend.
    if (window.App && window.App._config && window.App._config.environment) envoyer();
    else document.addEventListener('DOMContentLoaded', envoyer);
  }
  function montrer(nom) {
    Array.prototype.forEach.call(racine.querySelectorAll('[data-vue]'), function (v) {
      v.hidden = v.dataset.vue !== nom;
    });
    // « Il reste à le régler » : tant que rien n'est payé, et seulement là.
    var introReserve = $('[data-si-reserve-intro]');
    if (introReserve) introReserve.hidden = !(introReserve.dataset.reserve === 'oui' && ['pret', 'adresse', 'echoue'].indexOf(nom) >= 0);
    var vue = racine.querySelector('[data-vue="' + nom + '"]');
    if (vue && vue.hasAttribute('data-fin')) terminer();
    var titre = vue && vue.querySelector('h1, h2');
    if (titre) { titre.setAttribute('tabindex', '-1'); titre.focus({ preventScroll: true }); }
  }
  // La page de fin ne se montre qu'après un parcours : elle lit cette trace
  // (_includes/reservation/fin-garde.html).
  function allerALaFin() {
    try { sessionStorage.setItem('luminose_fin', 'oui'); } catch (e) { /* sans stockage, la page de fin reste ouverte à tous */ }
    location.assign(racine.dataset.suite);
  }
  // Une fin (data-fin sur la vue : le paiement reçu, la place gardée…) : la barre passe
  // à sa dernière étape, remplie, comme sur les pages de fin (corrections du 07/12/2026).
  function terminer() {
    var traits = document.querySelectorAll('.res-parcours-trait');
    var etapes = document.querySelectorAll('.res-parcours li');
    Array.prototype.forEach.call(traits, function (t) {
      t.classList.add('est-fait');
      if (t.firstElementChild) t.firstElementChild.removeAttribute('style');
    });
    Array.prototype.forEach.call(etapes, function (li, i) {
      var derniere = i === etapes.length - 1;
      li.classList.remove('est-en-cours', 'est-faite');
      li.classList.add(derniere ? 'est-en-cours' : 'est-faite');
      if (derniere) { li.setAttribute('aria-current', 'step'); return; }
      li.removeAttribute('aria-current');
      if (!li.querySelector('svg')) {
        li.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg><span class="is-sr-only">Fait : </span>');
      }
    });
  }
  // Les insécables d'une date et d'une heure (Florent, 17/12/2026) : « 9 h 30 », « 18 h »
  // et « 21 décembre » ne se coupent pas en fin de ligne.
  function insecables(texte) {
    return String(texte)
      .replace(/(\d) h (?=\d)/g, '$1\u00a0h\u00a0')
      .replace(/(\d) h\b/g, '$1\u00a0h')
      .replace(/(\d) (?=(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\b)/gi, '$1\u00a0');
  }
  function ecrire(selecteur, texte) {
    Array.prototype.forEach.call(racine.querySelectorAll(selecteur), function (el) { el.textContent = insecables(texte); });
  }
  function attendre(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function euros(centimes) {
    return (centimes / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: centimes % 100 ? 2 : 0 });
  }

  // Un appel à l'API : sa réponse JSON quand elle a répondu 200, sinon null (une panne).
  function appeler(chemin, corps) {
    var abandon = new AbortController();
    var delai = setTimeout(function () { abandon.abort(); }, 20000);
    return fetch(API + chemin, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corps),
      signal: abandon.signal,
      credentials: 'omit',
    }).then(function (r) {
      clearTimeout(delai);
      return r.status === 200 ? r.json() : null;
    }).catch(function () {
      clearTimeout(delai);
      return null;
    });
  }

  function nouvelleCleSeance() {
    var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
    return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(32)), function (o) { return alphabet[o % 64]; }).join('');
  }

  // La page de Stancer, dans la page. Elle prévient par des messages (postMessage) — mais
  // Safari sur iPhone ne les rend pas toujours (essai du 02/12/2026) : la page n'en dépend
  // pas. Tant que la fenêtre est ouverte, elle demande l'état du paiement toutes les quatre
  // secondes (`sonder`, qui rend 'recu', 'echoue', 'en_cours' ou null) ; tranché, la fenêtre
  // est retirée et `apres` conclut. Rend de quoi la fermer sans conclure. « finished » fait conclure sans attendre. Plus d'une
  // minute dans la validation de la banque : le repli est mis en avant.
  var STANCER = 'https://payment.stancer.com';
  function integrer(cadre, url, repli, apres, sonder) {
    repli.href = url;
    mesurer('Paiement commencé');
    // Un téléphone — écran étroit ou pointeur grossier, jamais le seul user-agent : la page
    // de Stancer en plein écran, plus lisible que dans une fenêtre (choix de Florent,
    // 02/12/2026). Stancer ramène ici (?retour=stancer, le jeton ou la référence après le
    // « # »), et la page vérifie le paiement au retour.
    // Ouvert par le lien d'un e-mail, un écran du site la précède (Florent, 21/12/2026) : son
    // bouton l'ouvre, et le retour du téléphone y ramène. Sur un récapitulatif, le bouton
    // « Payer » a déjà servi : la page de Stancer s'ouvre tout de suite.
    var vue = cadre.closest('[data-vue]');
    var surTelephone = vue && vue.querySelector('[data-payer-telephone]');
    if (surTelephone) {
      var telephone = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
      surTelephone.hidden = !telephone;
      cadre.hidden = telephone;
      var aide = vue.querySelector('[data-payer-aide]');
      if (aide) aide.hidden = telephone;
      if (telephone) {
        surTelephone.querySelector('[data-payer-bouton]').href = url;
        return;
      }
    } else if (window.matchMedia('(max-width: 768px), (pointer: coarse)').matches) {
      location.assign(url);
      return;
    }
    var f = document.createElement('iframe');
    f.src = url;
    f.title = 'Paiement par carte bancaire, chez Stancer';
    f.className = 'paiement-cadre';
    f.setAttribute('allow', 'payment');
    // La consigne de la banque : vide jusqu'à cette étape, mais déjà là, pour que son texte
    // soit annoncé (role="status") quand il arrive.
    var consigne = document.createElement('div');
    consigne.className = 'paiement-consigne';
    consigne.setAttribute('role', 'status');
    consigne.setAttribute('aria-live', 'polite');
    cadre.replaceChildren(consigne, f);
    var fini = false;
    var minuterie = null;
    function conclure() {
      if (fini) return;
      fini = true;
      validationDeLaBanque(false);
      cadre.replaceChildren();
      apres();
    }
    // La validation de la banque : Stancer donne à sa page toute la largeur de la fenêtre et
    // 480 px de haut, que rien ne change d'ici (ni largeur, ni hauteur, ni échelle, ni plein
    // écran : mesuré le 28/12/2026). Le conteneur passe donc en surcouche sur tout l'écran,
    // calée sur le cadre de la banque, avec ce qu'il faut faire écrit au-dessus. La fenêtre
    // n'est jamais déplacée dans la page : cela rechargerait le paiement.
    var aLaBanque = false;
    var endormis = [];
    function validationDeLaBanque(oui) {
      if (oui === aLaBanque) return;
      aLaBanque = oui;
      clearTimeout(minuterie);
      document.documentElement.classList.toggle('a-la-banque', oui);
      cadre.classList.toggle('est-en-surcouche', oui);
      f.classList.toggle('est-a-la-banque', oui);
      consigne.replaceChildren();
      endormis.forEach(function (el) { el.inert = false; });
      endormis = [];
      if (!oui) return;
      // Le reste de la page, sous la surcouche, ne se parcourt plus au clavier.
      for (var e = cadre; e !== document.body; e = e.parentElement) {
        Array.prototype.forEach.call(e.parentElement.children, function (el) {
          if (el !== e && !el.inert) { el.inert = true; endormis.push(el); }
        });
      }
      var titre = document.createElement('strong');
      titre.textContent = 'Confirmez le paiement auprès de votre banque';
      var texte = document.createElement('p');
      texte.textContent = 'Validez dans l’application de votre banque, ou saisissez le code qu’elle vous envoie. Si le bas du message est masqué, faites défiler le cadre.';
      consigne.append(titre, texte);
      // Écran trop bas pour la consigne et le cadre (moins de 600 px, comme dans la feuille de
      // style) : la surcouche s'ouvre sur la consigne. Sinon, sur le bas du cadre de la banque
      // (Stancer laisse 44 px de blanc dessous) : la consigne, collée en haut, ne couvre que
      // le montant, que la banque répète.
      cadre.scrollTop = window.innerHeight < 600 ? 0
        : f.getBoundingClientRect().bottom + cadre.scrollTop - 44 + 8 - window.innerHeight;
      minuterie = setTimeout(function () {
        repli.classList.add('est-mis-en-avant');
        // Le repli de la page est sous la surcouche : il se répète dans la consigne.
        var lien = document.createElement('a');
        lien.href = url;
        lien.textContent = 'Ouvrir la page de paiement';
        texte.append(' Rien ne se passe\u00a0? ', lien);
      }, 60000);
    }
    // Ce qui clôt l'étape de la banque ; un autre statut, intermédiaire, ne la ferme pas.
    var APRES_LA_BANQUE = ['secure-auth-end', 'secure-auth-error', 'finished', 'error', 'invalid'];
    window.addEventListener('message', function (e) {
      if (fini || e.origin !== STANCER || e.source !== f.contentWindow || !e.data || typeof e.data !== 'object') return;
      var hauteur = Number(e.data.height);
      // Sa page occupe toute la fenêtre : elle annonce au moins la hauteur que nous lui donnons,
      // plus 10. Suivre ce chiffre agrandissait la fenêtre à chaque message, et creusait un vide
      // autour du contenu (28/12/2026). Elle ne grandit que si le contenu dépasse vraiment.
      // Pendant la validation de la banque, la hauteur est fixée par la feuille de style.
      if (e.data.status !== 'secure-auth-start' && !aLaBanque && hauteur - 10 > f.clientHeight) f.style.height = Math.min(1400, hauteur) + 'px';
      if (e.data.status === 'secure-auth-start') validationDeLaBanque(true);
      if (APRES_LA_BANQUE.indexOf(e.data.status) !== -1 && aLaBanque) {
        validationDeLaBanque(false);
        f.scrollIntoView({ block: 'start' });
      }
      if (e.data.status === 'finished' || e.data.status === 'error') conclure();
    });
    var tours = 0;
    (function sonde() {
      if (fini || tours++ > 225) return;
      setTimeout(function () {
        if (fini) return;
        sonder().then(function (etat) {
          if (etat === 'recu' || etat === 'echoue') conclure(); else sonde();
        });
      }, 4000);
    })();
    return function () { fini = true; validationDeLaBanque(false); cadre.replaceChildren(); };
  }
  function surUnTelephone() { return window.matchMedia('(max-width: 768px), (pointer: coarse)').matches; }
  // Sur ordinateur, le paiement prend la place du récapitulatif : la synthèse vient d'être
  // relue, elle ne se répète pas (Florent, 22/12/2026). L'écran change de titre, et revient
  // tel qu'il était si le paiement se ferme ou échoue. Sur téléphone, Stancer est en plein
  // écran : rien ne change ici.
  function auPaiement(ecran, oui) {
    if (!ecran) return;
    if (oui && surUnTelephone()) return;
    Array.prototype.forEach.call(ecran.querySelectorAll('[data-hors-paiement]'), function (el) { el.hidden = oui; });
    Array.prototype.forEach.call(ecran.querySelectorAll('[data-au-paiement]'), function (el) { el.hidden = !oui; });
    if (!oui) return;
    var titre = ecran.querySelector('h1');
    if (titre) titre.focus({ preventScroll: true });
    var doux = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ecran.scrollIntoView({ block: 'start', behavior: doux ? 'smooth' : 'auto' });
  }

  // La réservation faite par carte a laissé sa page en l'état, pour y revenir (js/reservation.js) :
  // le paiement reçu, elle a fait son temps.
  function oublierLaReservation(reserve) {
    if (!reserve || !reserve.page || !/^\/[A-Za-z0-9/_.-]{1,200}$/.test(reserve.page)) return;
    try {
      sessionStorage.removeItem('luminose_questionnaire:' + reserve.page);
      sessionStorage.removeItem('luminose_blocage:' + reserve.page);
      if (reserve.attente) {
        sessionStorage.removeItem('luminose_reservation_en_attente');
        sessionStorage.removeItem('luminose_questionnaire:' + reserve.attente);
        sessionStorage.removeItem('luminose_blocage:' + reserve.attente);
      }
    } catch (e) { /* rien à effacer */ }
  }

  // Le retour de Stancer chargé DANS la fenêtre intégrée (son lien « cliquez ici ») : la
  // page en sort, et se recharge en entier à cette adresse — le jeton ou la référence
  // sont après le « # ».
  if (new URLSearchParams(location.search).get('retour') === 'stancer' && window.top !== window.self) {
    try { window.top.location.href = location.href; } catch (e) { /* une autre origine : rien à faire */ }
    return;
  }

  // ——— Payer une séance ———
  // Un lien d'avant le paiement par gestion (payer-seance.html?email=…, dans des e-mails
  // déjà envoyés) : le script de tête a retiré l'adresse e-mail de l'adresse de la page et
  // l'a rangée pour elle (_includes/head.html). Elle ne sert plus : on l'efface de l'onglet,
  // sans l'afficher ni l'envoyer, et la page le dit. L'état de l'historique s'en souvient,
  // pour qu'un rechargement dise la même chose.
  function ancienLien() {
    var recu = !!(window.luminoseParametres && Object.prototype.hasOwnProperty.call(window.luminoseParametres, 'email'));
    if (recu) delete window.luminoseParametres.email;
    try {
      var cle = 'luminose_parametres:' + location.pathname;
      var ranges = JSON.parse(sessionStorage.getItem(cle) || 'null');
      if (ranges && Object.prototype.hasOwnProperty.call(ranges, 'email')) {
        recu = true;
        delete ranges.email;
        if (Object.keys(ranges).length) sessionStorage.setItem(cle, JSON.stringify(ranges));
        else sessionStorage.removeItem(cle);
      }
    } catch (e) { /* sans stockage, rien n'y a été rangé */ }
    return recu || !!(history.state && history.state.ancienLien);
  }

  function seance() {
    var lu = /^#paiement=([A-Za-z0-9._-]{1,512})$/.exec(location.hash);
    var retour = new URLSearchParams(location.search).get('retour') === 'stancer';
    var ancien = ancienLien();
    // Le jeton gardé dans l'état de l'historique, pour cet onglet : un rechargement retrouve
    // le paiement au lieu de dire qu'il n'y a pas de lien (19/12/2026). Jamais au retour de
    // Stancer, qui a son propre chemin.
    var garde = !retour && history.state && typeof history.state.paiement === 'string'
      && /^[A-Za-z0-9._-]{1,512}$/.test(history.state.paiement) ? history.state.paiement : null;
    var jeton = lu ? lu[1] : garde;
    if (location.hash || retour || jeton) history.replaceState(jeton && !retour ? { paiement: jeton } : null, '', location.pathname);
    // Venu tout droit de la réservation, par carte (js/reservation.js, 16/12/2026) : la page
    // dit que le rendez-vous est réservé. Une date, rien de personnel ; deux heures au plus.
    var reserve = null;
    try {
      reserve = JSON.parse(sessionStorage.getItem('luminose_rdv_carte') || 'null');
      if (!reserve || !(reserve.expire > Date.now())) { reserve = null; sessionStorage.removeItem('luminose_rdv_carte'); }
    } catch (e) { reserve = null; }
    if (reserve && jeton) {
      // L'étapier du rendez-vous continue ici : son titre, ses étapes (js/parcours.js).
      if (window.Parcours) window.Parcours.reprendre('Paiement');
      Array.prototype.forEach.call(racine.querySelectorAll('[data-si-reserve]'), function (el) { el.hidden = false; });
      var introReserve = $('[data-si-reserve-intro]');
      if (introReserve) introReserve.dataset.reserve = 'oui';
      var quandReserve = $('[data-reserve-quand]');
      if (quandReserve) quandReserve.textContent = reserve.quand ? 'du ' + (reserve.quand.charAt(0).toLowerCase() + reserve.quand.slice(1)).replace(/,\s+à /, ' à ') : '';
    }
    if (!jeton && ancien && !retour) {
      history.replaceState({ ancienLien: true }, '', location.pathname);
      montrer('ancien-lien');
      return;
    }
    if (!jeton) { montrer(retour ? 'retour-sans-jeton' : 'sans-lien'); return; }

    function refus(reponse) {
      if (reponse && reponse.motif === 'lien_invalide') montrer('invalide');
      else montrer('panne');
    }

    var libelle = null;
    function finRecu() {
      if (reserve) oublierLaReservation(reserve);
      try { sessionStorage.removeItem('luminose_rdv_carte'); } catch (e) { /* rien à effacer */ }
      if (window.Parcours) window.Parcours.oublier();
      if (libelle) { ecrire('[data-libelle]', libelle); $('[data-si-libelle]').hidden = false; }
      montrer('recu');
    }

    function verifierLeRetour() {
      montrer('verification');
      var essais = 0;
      (function encore() {
        appeler('/v1/paiement-seance/etat', { jeton: jeton }).then(function (r) {
          if (!r || r.ok !== true) return refus(r);
          if (r.paiement === 'recu') {
            mesurer('Paiement abouti');
            ecrire('[data-montant-paye]', euros(r.montant_centimes));
            // La carte dit la séance : son libellé est déjà là si la page l'a ouverte ; au
            // retour d'une page Stancer ouverte en entier, gestion le redonne (la séance
            // réglée ne se paie plus : la réponse dit « recu », rien n'est créé).
            if (libelle) return finRecu();
            return appeler('/v1/paiement-seance', { jeton: jeton }).then(function (o) {
              if (o && o.ok === true && o.libelle) libelle = o.libelle;
              finRecu();
            });
          }
          if (r.paiement === 'echoue') return montrer('echoue');
          essais += 1;
          if (essais >= 20) return montrer('attente');
          attendre(3000).then(encore);
        });
      })();
    }

    function ouvrir() {
      montrer('chargement');
      var essais = 0;
      (function encore() {
        appeler('/v1/paiement-seance', { jeton: jeton }).then(function (r) {
          if (!r || r.ok !== true) return refus(r);
          libelle = r.libelle || null;
          ecrire('[data-libelle]', r.libelle);
          ecrire('[data-montant]', euros(r.montant_centimes));
          if (r.paiement === 'recu') return montrer('deja-reglee');
          // La fiche n'a pas d'adresse : la facture en a besoin. Son envoi lance le paiement.
          if (r.adresse_requise) {
            // En présence, le pays n'est pas demandé : la France, choisie d'office, part.
            var champPays = $('[data-champ-pays]');
            if (champPays && r.sur_place === true) { champPays.hidden = true; $('#ps-pays').value = 'FR'; }
            return montrer('adresse');
          }
          if (r.paiement === 'pret' && r.url_paiement) {
            montrer('pret');
            return integrer($('[data-cadre]'), r.url_paiement, $('[data-payer]'), verifierLeRetour, function () {
              return appeler('/v1/paiement-seance/etat', { jeton: jeton }).then(function (e) { return e && e.ok ? e.paiement : null; });
            });
          }
          // Le paiement se prépare chez Stancer : quelques secondes, d'ordinaire.
          montrer('preparation');
          essais += 1;
          if (essais >= 20) return montrer('panne');
          attendre(3000).then(encore);
        });
      })();
    }

    // Un autre lien ouvert dans le même onglet ne recharge pas la page : on la recharge.
    window.addEventListener('hashchange', function () { if (/^#paiement=/.test(location.hash)) location.reload(); });
    var formAdresse = $('[data-adresse]');
    var cleAdresse = null;
    if (formAdresse) formAdresse.addEventListener('submit', function (e) {
      e.preventDefault();
      var bouton = $('[data-envoyer-adresse]');
      if (bouton.disabled) return;
      var ok = true;
      Array.prototype.forEach.call(formAdresse.querySelectorAll('[data-requis]'), function (bloc) {
        var champ = bloc.querySelector('input');
        var bon = champ.checkValidity() && champ.value.trim() !== '';
        bloc.classList.toggle('est-en-erreur', !bon);
        if (!bon && ok) { champ.focus(); ok = false; }
      });
      if (!ok) return;
      bouton.disabled = true;
      bouton.classList.add('is-loading');
      cleAdresse = cleAdresse || nouvelleCleSeance();
      var f = formAdresse.elements;
      appeler('/v1/paiement-seance/adresse', {
        cle: cleAdresse, jeton: jeton, adresse: f.adresse.value.trim(), code_postal: f.code_postal.value.trim(),
        ville: f.ville.value.trim(), pays: f.pays.value, site_web: f.site_web.value,
      }).then(function (r) {
        bouton.disabled = false;
        bouton.classList.remove('is-loading');
        if (!r || r.ok !== true) return refus(r);
        ouvrir();
      });
    });

    var reessayer = $('[data-reessayer-verification]');
    if (reessayer) reessayer.addEventListener('click', verifierLeRetour);
    // Une carte refusée : un nouvel essai, ici même.
    var reessayerPaiement = $('[data-reessayer]');
    if (reessayerPaiement) reessayerPaiement.addEventListener('click', ouvrir);
    if (retour) verifierLeRetour(); else ouvrir();
  }

  // ——— Payer la séance que l'on vient de réserver, sur son récapitulatif (22/12/2026) ———
  // js/reservation.js donne l'adresse de la page de paiement (payer-seance.html#paiement=…),
  // que gestion vient de rendre ; `rendu` lui rend la main quand le paiement n'est pas ouvert.
  // Ce que le récapitulatif ne sait pas dire (une adresse à demander, un lien qui ne vaut
  // plus, un paiement déjà reçu) se dit sur la page de paiement.
  function reservation() {
    var fermerLeCadre = null;
    var tour = 0;
    var ecran = racine.closest('[data-ecran]');
    function fermer() {
      tour += 1;
      if (fermerLeCadre) fermerLeCadre();
      fermerLeCadre = null;
      racine.hidden = true;
      auPaiement(ecran, false);
    }
    function ouvrir(lien, rendu) {
      fermer();
      var ici = tour;
      var jeton = (/#paiement=([A-Za-z0-9._-]{1,512})$/.exec(lien) || [])[1];
      if (!jeton) { location.assign(lien); return; }
      function enCours() { return ici === tour; }
      function rater(vue) { auPaiement(ecran, false); montrer(vue); rendu(); }
      function etat() {
        return appeler('/v1/paiement-seance/etat', { jeton: jeton }).then(function (e) { return e && e.ok ? e.paiement : null; });
      }
      racine.hidden = false;
      montrer('chargement');
      auPaiement(ecran, true);
      mesurer('Paiement par carte — après la réservation');
      var essais = 0;
      (function encore() {
        appeler('/v1/paiement-seance', { jeton: jeton }).then(function (r) {
          if (!enCours()) return;
          if (!r) return rater('panne');
          if (r.ok !== true || r.adresse_requise || r.paiement === 'recu') { location.assign(lien); return; }
          if (r.paiement === 'pret' && r.url_paiement) {
            // Sur téléphone, la page de Stancer part tout de suite : l'écran attend.
            if (!surUnTelephone()) montrer('pret');
            fermerLeCadre = integrer($('[data-cadre]'), r.url_paiement, $('[data-payer]'), function () {
              fermerLeCadre = null;
              etat().then(function (e) {
                if (!enCours()) return;
                if (e === 'echoue') return rater('echoue');
                location.assign(racine.dataset.page + '?retour=stancer#paiement=' + jeton);
              });
            }, etat) || null;
            return;
          }
          // Le paiement se prépare chez Stancer : quelques secondes, d'ordinaire.
          essais += 1;
          if (essais >= 20) return rater('panne');
          attendre(3000).then(function () { if (enCours()) encore(); });
        });
      })();
    }
    window.LuminosePaiement = { ouvrir: ouvrir, fermer: fermer };
  }

  // ——— S'inscrire à une journée et la payer ———
  var CLE_INSCRIPTION = 'luminose_inscription';
  // Le sur-titre d'une inscription : l'évènement et sa date (06/12/2026), repris de
  // l'étape 1 ou du libellé de gestion ; gardé dans l'onglet pour la page de fin.
  var CLE_SURTITRE = 'luminose_inscription_surtitre';
  function poserLeSurtitre(texte) {
    var surtitre = document.querySelector('.res-surtitre');
    texte = texte ? String(texte).trim().slice(0, 200) : '';
    if (!surtitre || !texte) return;
    surtitre.firstElementChild.textContent = texte;
    surtitre.title = texte;
    try { sessionStorage.setItem(CLE_SURTITRE, texte); } catch (e) { /* sans stockage, la fin dit « Inscription » */ }
  }

  function inscription() {
    var form = $('[data-inscription]');
    var bouton = $('[data-continuer]');
    var reference = null;
    var cle = null;
    // De quoi fermer la fenêtre de Stancer, tant qu'elle est ouverte.
    var fermerLeCadre = null;
    // Un stage offert (data-offert, posé par la page d'après le prix du stage, 19/12/2026) :
    // ni modalités, ni paiement, ni code promo ; « Confirmer l'inscription » suffit.
    var offert = racine.hasAttribute('data-offert');
    // Un code promo qui ne laisse rien à payer : le paiement se retire aussi.
    var codeSoldeTout = false;

    // Payer une inscription déjà enregistrée : par le jeton du lien reçu, ou par la référence.
    function payer(corps) {
      montrer('chargement');
      appeler('/v1/inscriptions/paiement', corps).then(function (r) {
        if (!r) return montrer('panne');
        if (r.ok !== true) {
          if (r.motif === 'lien_invalide') return montrer('invalide');
          if (r.motif === 'journee_complete') return montrer('complet');
          return montrer('panne');
        }
        reference = r.inscription;
        poserLeSurtitre(r.libelle);
        ecrire('[data-libelle]', r.libelle);
        ecrire('[data-libelle-texte]', r.libelle);
        ecrire('[data-montant]', euros(r.montant_centimes));
        if (r.paiement === 'recu' || !r.url_paiement) return montrer('deja-reglee');
        var libelle = $('[data-libelle]');
        if (libelle) libelle.hidden = false;
        montrer('carte');
        // Dans l'écran affiché : le récapitulatif, masqué, a aussi son cadre, et la page de carte
        // s'y ouvrait sans se voir (25/12/2026).
        integrer($('[data-vue="carte"] [data-cadre]'), r.url_paiement, $('[data-vue="carte"] [data-payer-repli]'), verifierInscription, sonderInscription);
      });
    }
    function sonderInscription() {
      return appeler('/v1/inscriptions/etat', { inscription: reference }).then(function (e) { return e && e.ok ? e.paiement : null; });
    }
    var reessayer = $('[data-reessayer]');
    if (reessayer) reessayer.addEventListener('click', function () { if (reference) payer({ inscription: reference }); });

    // Au retour d'une page Stancer ouverte en entier : la référence est après le « # ».
    var luRetour = /^#inscription=([A-Za-z0-9_-]{16,64})$/.exec(location.hash);
    if (luRetour && new URLSearchParams(location.search).get('retour') === 'stancer') {
      history.replaceState(null, '', location.pathname);
      reference = luRetour[1];
      verifierInscription();
      return;
    }

    // Le lien d'un e-mail : le jeton est lu, puis retiré aussitôt de l'adresse.
    var luLien = /^#paiement=([A-Za-z0-9._-]{1,512})$/.exec(location.hash);
    // Un autre lien ouvert dans le même onglet ne recharge pas la page : on la recharge.
    window.addEventListener('hashchange', function () { if (/^#paiement=/.test(location.hash)) location.reload(); });
    if (luLien) {
      history.replaceState(null, '', location.pathname);
      payer({ jeton: luLien[1] });
      return;
    }

    var garde = null;
    try { garde = JSON.parse(sessionStorage.getItem(CLE_INSCRIPTION) || 'null'); } catch (e) { garde = null; }
    // Rechargée après l'inscription (le retour du téléphone depuis Stancer, 21/12/2026) :
    // l'état de l'historique garde la référence, l'onglet le stage. On retrouve le
    // récapitulatif, avec le bouton du paiement (22/12/2026) ; sans le stage, le paiement seul.
    var gardee = history.state && typeof history.state.inscription === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(history.state.inscription)
      ? history.state.inscription : null;
    var dejaInscrit = !!(gardee && garde && garde.faite === gardee);
    if (gardee) reference = gardee;
    if (gardee && !dejaInscrit) { payer({ inscription: reference }); return; }
    // Une inscription déjà faite, retrouvée par une autre arrivée : on n'y revient pas.
    if (garde && garde.faite && !dejaInscrit) garde = null;
    var evenement = garde && garde.evenement ? String(garde.evenement).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) : null;
    if (!evenement) { montrer('sans-journee'); return; }
    if (garde.surtitre && garde.surtitre !== 'Inscription') poserLeSurtitre(garde.surtitre);
    // L'identité saisie à l'étape 1 : ni redemandée, ni modifiable ici (Florent, 03/12/2026).
    // Il en manque une part (le téléphone est facultatif) : on reprend l'inscription.
    function lu(champ) { return garde.identite && garde.identite[champ] ? String(garde.identite[champ]).trim() : ''; }
    var identite = { civilite: lu('civilite'), prenom: lu('prenom'), nom: lu('nom'), email: lu('email'), telephone: lu('telephone') };
    if (!dejaInscrit && (!identite.prenom || !identite.nom || !identite.email)) { montrer('sans-identite'); return; }
    // Le retour vers l'étape 1 (17/12/2026), sur l'écran qu'on y a quitté : rien n'est encore
    // parti, sa saisie est gardée. Il disparaît avec cet écran : une fois l'inscription
    // enregistrée, aucun retour ne ramène avant elle.
    var etapeUne = garde.retour && /^\/[A-Za-z0-9/_.-]{1,200}$/.test(String(garde.retour.page || '')) ? garde.retour : null;
    var lienRetour = $('[data-retour-page]');
    if (lienRetour && etapeUne) {
      lienRetour.setAttribute('href', etapeUne.page);
      lienRetour.querySelector('[data-retour-libelle]').textContent = etapeUne.nom ? String(etapeUne.nom).slice(0, 80) : 'Votre inscription';
      lienRetour.hidden = false;
    }
    // Le questionnaire de l'étape 1, joint à l'inscription : les deux partent ensemble, ou
    // rien (une inscription complète, ou rien, 15/12/2026). Et la place gardée quinze
    // minutes, que gestion rend à l'inscription.
    var questionnaireJoint = garde.questionnaire && typeof garde.questionnaire === 'object' ? garde.questionnaire : null;
    var blocage = /^[A-Za-z0-9_-]{16,64}$/.test(String(garde.blocage || '')) ? garde.blocage : null;
    var adresseJointe = garde.adresse && typeof garde.adresse === 'object' && garde.adresse.adresse
      ? { adresse: String(garde.adresse.adresse), code_postal: String(garde.adresse.code_postal || ''), ville: String(garde.adresse.ville || ''), pays: String(garde.adresse.pays || 'FR') }
      : null;
    Array.prototype.forEach.call(racine.querySelectorAll('[data-si-payant]'), function (el) { el.hidden = offert; });
    var recap = $('[data-vue="coordonnees"]');
    function rienAPayer() { return offert || codeSoldeTout; }
    // Le règlement choisi : « carte », « virement », ou rien encore. Inscrite par carte, la
    // personne n'a plus ce choix sous les yeux : « Régler plutôt par virement » le change.
    function choix() {
      if (dejaInscrit) return 'carte';
      var coche = form.querySelector('input[name="paiement"]:checked');
      return coche ? coche.value : null;
    }
    function parVirement() { return choix() === 'virement'; }
    // Ce qu'il y a à payer, en centimes : le prix affiché du stage (data-prix, posé par la
    // page), puis ce que gestion dit. Inconnu : le bouton ne donne pas de montant.
    var prix = /^\d+$/.test(racine.dataset.prix || '') ? Number(racine.dataset.prix) : null;
    var aPayer = dejaInscrit && history.state.montant > 0 ? Number(history.state.montant) : prix;

    // La barre (19/12/2026) : Inscription, Questionnaire quand le stage le demande, Paiement
    // quand il y a à payer par carte, Confirmation. Le récapitulatif clôt l'étape d'avant le paiement ;
    // l'inscription enregistrée, il porte l'étape Paiement (22/12/2026).
    function poserLaBarre() {
      var ol = document.querySelector('.res-parcours');
      if (!window.Parcours || !ol) return;
      var complet = (questionnaireJoint || garde.avecQuestionnaire ? ['Inscription', 'Questionnaire'] : ['Inscription']).concat(['Paiement', 'Confirmation']);
      var sansPaiement = rienAPayer() || parVirement();
      var voulues = sansPaiement ? complet.filter(function (l) { return l !== 'Paiement'; }) : complet;
      ol.dataset.libelles = complet.join('|');
      if (dejaInscrit) window.Parcours.rendre(voulues, voulues.indexOf('Paiement'), '50%');
      else window.Parcours.rendre(voulues, voulues.indexOf(sansPaiement ? 'Confirmation' : 'Paiement') - 1, '90%');
    }
    // Le récapitulatif dit ce qui va se passer : le montant, le règlement, et le bouton —
    // « Payer 30 € par carte », ou « Confirmer l'inscription » par virement ou sans rien à payer.
    function suivre() {
      var payant = !rienAPayer();
      var parCarte = payant && choix() === 'carte';
      bouton.textContent = parCarte ? 'Payer ' + (aPayer ? insecables(euros(aPayer)) + ' ' : '') + 'par carte' : 'Confirmer l\'inscription';
      Array.prototype.forEach.call(recap.querySelectorAll('[data-si-a-payer]'), function (el) { el.hidden = !payant; });
      var aide = recap.querySelector('[data-reglement-carte]');
      if (aide) aide.hidden = !parCarte || dejaInscrit;
      var ligneReglement = recap.querySelector('[data-recap-ligne="reglement"]');
      if (ligneReglement) {
        ligneReglement.hidden = !payant || !choix();
        ligneReglement.querySelector('dd').textContent = parVirement() ? 'Par virement, dès que possible' : 'Par carte, maintenant';
      }
      var plutot = recap.querySelector('[data-virement-plutot]');
      if (plutot) plutot.hidden = !dejaInscrit || !payant;
      // Une réduction : la synthèse dit ce qu'il reste à payer, sous le tarif.
      var reste = recap.querySelector('[data-recap-ligne="reste"]');
      if (reste) {
        reste.hidden = offert || !(codeSoldeTout || (aPayer !== null && prix !== null && aPayer !== prix));
        reste.querySelector('dd').textContent = codeSoldeTout ? 'Rien' : aPayer !== null ? insecables(euros(aPayer)) : '';
      }
      // L'inscription enregistrée : les cases et le code s'effacent, il reste à payer.
      Array.prototype.forEach.call(recap.querySelectorAll('[data-avant-envoi]'), function (el) { if (dejaInscrit) el.hidden = true; });
      recap.querySelector('[data-deja-inscrit]').hidden = !dejaInscrit;
      if (dejaInscrit && lienRetour) lienRetour.hidden = true;
      poserLaBarre();
    }
    suivre();
    montrer('coordonnees');
    Array.prototype.forEach.call(form.querySelectorAll('input[name="paiement"]'), function (c) {
      c.addEventListener('change', function () {
        c.closest('[data-requis]').classList.remove('est-en-erreur');
        suivre();
      });
    });

    var textePlace = $('[data-place-garde]');
    if (textePlace && blocage && garde.jusqua && window.LuminoseBlocage) {
      window.LuminoseBlocage.afficher(textePlace, garde.jusqua, 'Votre place', function () { mesurer('Blocage expiré', { quoi: 'place' }); });
    }

    // Le code promo : gestion dit ce qu'il reste à payer. Rien n'est gardé ici que le code.
    var codeApplique = null;
    var champCode = form.elements.code_promo;
    var boutonCode = $('[data-appliquer-code]');
    var erreurCode = $('[data-code-erreur]');
    var okCode = $('[data-code-ok]');
    function retirerCode() {
      codeApplique = null;
      okCode.hidden = true;
      codeSoldeTout = false;
      aPayer = prix;
      suivre();
    }
    function appliquerCode() {
      var code = champCode.value.trim().toUpperCase();
      erreurCode.hidden = true;
      retirerCode();
      if (!code) return;
      if (!/^[A-Z0-9_-]{2,40}$/.test(code)) { erreurCode.hidden = false; return; }
      boutonCode.disabled = true;
      boutonCode.classList.add('is-loading');
      // Pas d'envoi pendant la vérification : l'inscription partirait sans le code.
      bouton.disabled = true;
      appeler('/v1/inscriptions/code-promo', { evenement: evenement, code: code }).then(function (r) {
        boutonCode.disabled = false;
        boutonCode.classList.remove('is-loading');
        bouton.disabled = false;
        if (!r) { erreurCode.textContent = 'Le code ne peut pas être vérifié pour l’instant. Réessayez dans un moment.'; erreurCode.hidden = false; return; }
        erreurCode.textContent = 'Ce code n’est pas valable pour ce stage.';
        if (r.ok !== true) { erreurCode.hidden = false; return; }
        codeApplique = r.code;
        okCode.textContent = 'Code ' + r.code + ' appliqué : −' + euros(r.reduction_centimes) + '. '
          + (r.montant_centimes > 0 ? 'Il vous reste ' + euros(r.montant_centimes) + ' à payer.' : 'Il ne vous reste rien à payer.');
        okCode.hidden = false;
        codeSoldeTout = !(r.montant_centimes > 0);
        aPayer = Number(r.montant_centimes);
        suivre();
      });
    }
    boutonCode.addEventListener('click', appliquerCode);
    champCode.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); appliquerCode(); }
    });
    // Un code modifié après avoir été appliqué n'est plus appliqué.
    champCode.addEventListener('input', function () { if (codeApplique && champCode.value.trim().toUpperCase() !== codeApplique) retirerCode(); erreurCode.hidden = true; });

    function nouvelleCle() {
      var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
      return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(32)), function (o) { return alphabet[o % 64]; }).join('');
    }

    function valide() {
      var ok = true;
      Array.prototype.forEach.call(form.querySelectorAll('[data-requis]'), function (bloc) {
        // Ce qui est masqué (les modalités d'un stage offert) ne compte pas.
        if (bloc.closest('[hidden]')) { bloc.classList.remove('est-en-erreur'); return; }
        var champs = bloc.querySelectorAll('input');
        var champ = champs[0];
        var bon = champ.type === 'radio'
          ? Array.prototype.some.call(champs, function (c) { return c.checked; })
          : champ.type === 'checkbox' ? champ.checked : champ.checkValidity() && champ.value.trim() !== '';
        bloc.classList.toggle('est-en-erreur', !bon);
        if (!bon && ok) { champ.focus(); ok = false; }
      });
      return ok;
    }

    // ——— Le paiement, sur le récapitulatif (Florent, 22/12/2026) ———
    // Sur ordinateur, le formulaire de Stancer remplace la synthèse ; sur téléphone, sa
    // page prend tout l'écran, et en revenir ramène ici, avec le même bouton.
    var urlCarte = null;
    var zone = recap.querySelector('[data-paiement-ici]');
    var nav = recap.querySelector('.res-nav');
    function direDansLaZone(nom) {
      zone.hidden = false;
      Array.prototype.forEach.call(zone.querySelectorAll('[data-etat]'), function (el) { el.hidden = el.dataset.etat !== nom; });
    }
    function rendreLeBouton() {
      nav.hidden = false;
      zone.hidden = true;
      auPaiement(recap, false);
      bouton.disabled = false;
      bouton.classList.remove('is-loading');
    }
    function payerIci() {
      nav.hidden = true;
      auPaiement(recap, true);
      direDansLaZone('chargement');
      if (urlCarte) return ouvrirIci();
      // La page rechargée ne sait plus l'adresse du paiement : gestion la redonne.
      appeler('/v1/inscriptions/paiement', { inscription: reference }).then(function (r) {
        if (!r) { nav.hidden = false; auPaiement(recap, false); return direDansLaZone('panne'); }
        if (r.ok !== true) return montrer(r.motif === 'lien_invalide' ? 'invalide' : r.motif === 'journee_complete' ? 'complet' : 'panne');
        if (r.paiement === 'recu' || !r.url_paiement) { ecrire('[data-libelle-texte]', r.libelle); return montrer('deja-reglee'); }
        urlCarte = r.url_paiement;
        ouvrirIci();
      });
    }
    function ouvrirIci() {
      if (!surUnTelephone()) direDansLaZone('pret');
      fermerLeCadre = integrer(zone.querySelector('[data-cadre]'), urlCarte, zone.querySelector('[data-payer-repli]'), function () {
        fermerLeCadre = null;
        verifierInscription();
      }, sonderInscription) || null;
    }

    // La place gardée, à régler par virement : la fin de l'inscription. Plus rien n'est à
    // reprendre ici, l'e-mail porte les coordonnées bancaires et le lien pour payer par carte.
    function finVirement() {
      if (fermerLeCadre) fermerLeCadre();
      fermerLeCadre = null;
      try { sessionStorage.removeItem(CLE_INSCRIPTION); } catch (e) { /* rien à effacer */ }
      try { history.replaceState(null, '', location.pathname); } catch (e) { /* rien à oublier */ }
      if (aPayer) ecrire('[data-montant]', euros(aPayer));
      if (garde.surtitre && garde.surtitre !== 'Inscription') { ecrire('[data-stage]', garde.surtitre); $('[data-si-stage]').hidden = false; }
      if (window.Parcours) window.Parcours.oublier();
      montrer('virement');
    }
    // « Régler plutôt par virement » : un double clic n'envoie qu'une demande.
    var lienVirement = recap.querySelector('[data-regler-virement]');
    var changement = false;
    if (lienVirement) lienVirement.addEventListener('click', function (e) {
      e.preventDefault();
      if (changement || !reference) return;
      changement = true;
      var erreur = recap.querySelector('[data-virement-erreur]');
      erreur.hidden = true;
      lienVirement.setAttribute('aria-busy', 'true');
      appeler('/v1/inscriptions/reglement', { inscription: reference, paiement: 'virement' }).then(function (r) {
        changement = false;
        lienVirement.removeAttribute('aria-busy');
        if (!r || r.ok !== true) { erreur.hidden = false; return; }
        // La carte vient d'être débitée : la fin d'un paiement abouti (25/12/2026).
        if (r.paiement === 'recu') return verifierInscription();
        mesurer('Règlement changé', { mode: 'virement' });
        dejaInscrit = false;
        form.elements.paiement.value = 'virement';
        poserLaBarre();
        finVirement();
      });
    });
    // Revenu de la page de Stancer sans rechargement : la page est telle qu'on l'a quittée.
    window.addEventListener('pageshow', function (e) { if (e.persisted && dejaInscrit) rendreLeBouton(); });

    // Le montant vient toujours de gestion ; quand il n'y a rien à payer, elle répond « aucun ».
    function envoyer() {
      if (bouton.disabled) return;
      if (dejaInscrit) return payerIci();
      if (!valide()) return;
      bouton.disabled = true;
      bouton.classList.add('is-loading');
      // Une clé par envoi : un double clic, une relance après une coupure rendent la même
      // inscription, sans seconde place (règle 5 de gestion).
      cle = cle || nouvelleCle();
      var envoi = {
        cle: cle,
        evenement: evenement,
        identite: {
          // La civilité de l'étape d'avant (07/12/2026) ; « Autre » ne part pas : gestion ne connaît que Mme et M.
          civilite: identite.civilite === 'Mme' || identite.civilite === 'M.' ? identite.civilite : null,
          prenom: identite.prenom,
          nom: identite.nom,
          email: identite.email,
          telephone: identite.telephone || null,
        },
        // Rien à payer : gestion confirme sans regarder le règlement, mais elle en attend un.
        paiement: parVirement() ? 'virement' : 'carte',
        site_web: form.elements.site_web.value,
      };
      if (questionnaireJoint) envoi.questionnaire = questionnaireJoint;
      // L'adresse de facturation de l'étape 1 (21/12/2026), sans rien d'autre que ses quatre champs.
      if (adresseJointe) envoi.adresse = adresseJointe;
      if (blocage) envoi.blocage = blocage;
      if (codeApplique) envoi.code_promo = codeApplique;
      appeler('/v1/inscriptions', envoi).then(function (r) {
        bouton.disabled = false;
        bouton.classList.remove('is-loading');
        if (!r) { cle = null; return montrer('panne'); }
        if (r.ok !== true) {
          cle = null;
          if (r.motif === 'journee_complete') return montrer('complet');
          // Le code ne vaut plus (sa dernière utilisation vient d'être prise, ou il a pris fin).
          if (r.motif === 'code_invalide') { retirerCode(); erreurCode.hidden = false; return champCode.focus(); }
          if (r.motif === 'invalide' && r.champs && r.champs.indexOf('evenement') >= 0) return montrer('sans-journee');
          // Le questionnaire ou l'adresse manque ou ne passe pas : on reprend l'inscription à l'étape 1.
          if (r.motif === 'invalide' && r.champs && r.champs.some(function (c) { return /^(questionnaire|adresse)/.test(c); })) return montrer('sans-identite');
          // Inscrite, mais Stancer refuse le paiement : la place est gardée, et rien ici ne doit
          // laisser s'inscrire une seconde fois, pas même un rechargement (27/12/2026).
          if (r.motif === 'paiement_refuse') {
            try {
              sessionStorage.removeItem(CLE_INSCRIPTION);
              sessionStorage.removeItem('luminose_blocage_place');
              if (etapeUne) sessionStorage.removeItem('luminose_questionnaire:' + etapeUne.page);
            } catch (e2) { /* rien à effacer */ }
            if (textePlace && window.LuminoseBlocage) window.LuminoseBlocage.afficher(textePlace, '', 'Votre place');
            return montrer('paiement-refuse');
          }
          // Refusée par Gestion (trop d'inscriptions en attente…) : il n'y a pas encore de paiement.
          return montrer('refus');
        }
        reference = r.inscription;
        mesurer('Inscription envoyée', { mode: ['carte', 'virement', 'aucun'].indexOf(r.paiement && r.paiement.mode) >= 0 ? r.paiement.mode : 'carte' });
        try {
          // Du stage, il ne reste que de quoi réécrire le récapitulatif : ni nom, ni réponse.
          sessionStorage.setItem(CLE_INSCRIPTION, JSON.stringify({ evenement: evenement, surtitre: garde.surtitre || null, faite: reference, avecQuestionnaire: !!questionnaireJoint }));
          sessionStorage.removeItem('luminose_blocage_place');
          // Le brouillon de l'étape 1 a fait son temps : y revenir ne rouvre plus la saisie.
          if (etapeUne) sessionStorage.removeItem('luminose_questionnaire:' + etapeUne.page);
        } catch (e2) { /* rien à effacer */ }
        if (textePlace && window.LuminoseBlocage) window.LuminoseBlocage.afficher(textePlace, '', 'Votre place');
        // Le stage, pour la page de fin : elle y lit s'il demande le questionnaire de santé.
        // Et si la personne a déjà pratiqué avec Florent (sa réponse, version « suivi ») : l'entretien
        // préalable ne se dit qu'à une première fois (26/12/2026).
        try {
          sessionStorage.setItem('luminose_inscription_evenement', evenement);
          sessionStorage.setItem('luminose_inscription_premiere', !questionnaireJoint ? '' : questionnaireJoint.version === 'suivi' ? 'non' : 'oui');
        } catch (e3) { /* la fin ne le dira pas */ }
        if (r.paiement.mode === 'aucun') {
          // Rien à payer : la confirmation reprend la barre, sans l'étape Paiement.
          codeSoldeTout = true;
          poserLaBarre();
          try { sessionStorage.removeItem(CLE_INSCRIPTION); } catch (e4) { /* rien à effacer */ }
          if (window.Parcours) window.Parcours.retenir();
          return allerALaFin();
        }
        ecrire('[data-montant]', euros(r.montant_centimes));
        aPayer = Number(r.montant_centimes);
        if (r.paiement.mode === 'virement') return finVirement();
        urlCarte = r.paiement.url_paiement;
        dejaInscrit = true;
        // Un rechargement (le retour du téléphone depuis Stancer) retrouve le paiement.
        try { history.replaceState({ inscription: reference, montant: aPayer }, '', location.pathname); } catch (e) { /* la page dira de reprendre */ }
        suivre();
        payerIci();
      });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); envoyer(); });

    // Le paiement est envoyé : gestion le relit chez Stancer, et le confirme.
    function verifierInscription() {
      montrer('verification');
      var essais = 0;
      (function encore() {
        appeler('/v1/inscriptions/etat', { inscription: reference }).then(function (r) {
          if (r && r.ok === true && r.paiement === 'recu') {
            mesurer('Paiement abouti');
            try { sessionStorage.removeItem(CLE_INSCRIPTION); } catch (e) { /* rien à effacer */ }
            if (window.Parcours) window.Parcours.retenir();
            return allerALaFin();
          }
          if (r && r.ok === true && r.paiement === 'echoue') return montrer('echoue');
          if (!r || r.ok !== true) return montrer('panne');
          essais += 1;
          if (essais >= 20) return montrer('attente');
          attendre(3000).then(encore);
        });
      })();
    }
  }

  // ——— Commander l'Oracle (lot 7 de gestion, 09/12/2026) ———
  // Les coordonnées et l'adresse de livraison partent à POST /v1/oracle/commande : gestion
  // fixe le montant (le prix réglé dans la console, port compris), garde la commande et crée
  // le paiement chez Stancer. Payé, POST /v1/oracle/etat jusqu'à « recu », puis la page de
  // confirmation (data-suite). Au retour d'une page Stancer ouverte en entier :
  // ?retour=stancer#<référence>. Une clé par envoi : un double clic rend la même commande.
  function oracle() {
    var form = $('[data-commande]');
    var bouton = $('[data-continuer]');
    var reference = null;
    var cle = null;
    var prixAffiche = false;

    // La commande envoyée, gardée dans l'onglet le temps du paiement : sur téléphone, la page
    // de Stancer remplace celle-ci, et « réessayer » rouvrait un formulaire vide (25/12/2026).
    // Effacée dès que le paiement est reçu, et au bout de deux heures.
    var CLE_COMMANDE = 'luminose_oracle';
    var CHAMPS = ['prenom', 'nom', 'email', 'telephone', 'adresse', 'complement', 'code_postal', 'ville',
      'f_nom', 'f_adresse', 'f_complement', 'f_code_postal', 'f_ville', 'f_pays'];
    function garderLaCommande() {
      var civ = form.querySelector('input[name="civilite"]:checked');
      var valeurs = {};
      CHAMPS.forEach(function (nom) { valeurs[nom] = form.elements[nom].value; });
      try {
        sessionStorage.setItem(CLE_COMMANDE, JSON.stringify({ cle: cle, expire: Date.now() + 7200000, civilite: civ ? civ.value : null,
          facturation: form.elements.facturation_autre.checked, valeurs: valeurs }));
      } catch (e) { /* sans stockage, « réessayer » redemande la saisie */ }
    }
    function oublierLaCommande() {
      try { sessionStorage.removeItem(CLE_COMMANDE); } catch (e) { /* rien à effacer */ }
    }
    function reprendreLaCommande() {
      var g = null;
      try { g = JSON.parse(sessionStorage.getItem(CLE_COMMANDE) || 'null'); } catch (e) { g = null; }
      if (!g || !g.valeurs || !(g.expire > Date.now())) return oublierLaCommande();
      CHAMPS.forEach(function (nom) { if (typeof g.valeurs[nom] === 'string') form.elements[nom].value = g.valeurs[nom]; });
      Array.prototype.forEach.call(form.querySelectorAll('input[name="civilite"]'), function (c) { c.checked = c.value === g.civilite; });
      form.elements.facturation_autre.checked = g.facturation === true;
      return typeof g.cle === 'string' ? g.cle : null;
    }

    // Le formulaire, avec le prix réglé dans Gestion. On ne commande pas sans l'avoir vu : le
    // bouton attend le prix ; sans prix, la commande est indisponible.
    function commander() {
      montrer('coordonnees');
      if (prixAffiche) return;
      bouton.disabled = true;
      window.PrixOracle.lire(API).then(function (p) {
        if (!p) return montrer('panne');
        ecrire('[data-prix-livre]', window.PrixOracle.euros(p.prix - p.port, true));
        ecrire('[data-prix-port]', window.PrixOracle.euros(p.port, true));
        ecrire('[data-prix-total]', window.PrixOracle.euros(p.prix, true));
        prixAffiche = true;
        bouton.disabled = false;
      });
    }

    function sonder() {
      return appeler('/v1/oracle/etat', { commande: reference }).then(function (e) { return e && e.ok ? e.paiement : null; });
    }
    function verifier() {
      montrer('verification');
      var essais = 0;
      (function encore() {
        appeler('/v1/oracle/etat', { commande: reference }).then(function (r) {
          if (r && r.ok === true && r.paiement === 'recu') { mesurer('Paiement abouti'); oublierLaCommande(); return allerALaFin(); }
          if (r && r.ok === true && r.paiement === 'echoue') return montrer('echoue');
          if (!r || r.ok !== true) return montrer('panne');
          essais += 1;
          if (essais >= 20) return montrer('attente');
          attendre(3000).then(encore);
        });
      })();
    }

    var luRetour = /^#([A-Za-z0-9_-]{16,64})$/.exec(location.hash);
    if (luRetour && new URLSearchParams(location.search).get('retour') === 'stancer') {
      history.replaceState(null, '', location.pathname);
      reference = luRetour[1];
      cle = reprendreLaCommande() || null;
      verifier();
    } else {
      // Revenu sans payer : la saisie est là, et peut changer ; l'envoi fera une autre commande.
      reprendreLaCommande();
      commander();
    }
    var reessayerVerification = $('[data-reessayer-verification]');
    if (reessayerVerification) reessayerVerification.addEventListener('click', verifier);

    function valide() {
      var ok = true;
      Array.prototype.forEach.call(form.querySelectorAll('[data-requis]'), function (bloc) {
        // L'adresse de facturation repliée ne compte pas.
        if (bloc.closest('[hidden]')) { bloc.classList.remove('est-en-erreur'); return; }
        var champs = bloc.querySelectorAll('input');
        var champ = champs[0];
        var vide = champ.value.trim() === '';
        // La civilité : l'un des trois boutons choisi.
        var bon = champ.type === 'radio'
          ? Array.prototype.some.call(champs, function (c) { return c.checked; })
          : champ.checkValidity() && (!vide || bloc.hasAttribute('data-facultatif'));
        bloc.classList.toggle('est-en-erreur', !bon);
        if (!bon && ok) { champ.focus(); ok = false; }
      });
      return ok;
    }

    // Une adresse de facturation différente : ses champs apparaissent, et deviennent requis.
    var autre = form.elements.facturation_autre;
    var facturation = $('[data-facturation]');
    autre.addEventListener('change', function () { facturation.hidden = !autre.checked; });
    facturation.hidden = !autre.checked;

    function envoyer() {
      if (bouton.disabled || !valide()) return;
      bouton.disabled = true;
      bouton.classList.add('is-loading');
      cle = cle || nouvelleCleSeance();
      var f = form.elements;
      var civ = form.querySelector('input[name="civilite"]:checked');
      appeler('/v1/oracle/commande', {
        cle: cle,
        // « Autre » ne part pas : Gestion ne connaît que « Mme » et « M. », comme pour un rendez-vous.
        civilite: civ && (civ.value === 'Mme' || civ.value === 'M.') ? civ.value : null,
        prenom: f.prenom.value.trim(),
        nom: f.nom.value.trim(),
        email: f.email.value.trim(),
        telephone: f.telephone.value.trim() || null,
        adresse: f.adresse.value.trim(),
        complement: f.complement.value.trim() || null,
        code_postal: f.code_postal.value.trim(),
        ville: f.ville.value.trim(),
        pays: f.pays.value,
        facturation: autre.checked ? {
          nom: f.f_nom.value.trim() || null,
          adresse: f.f_adresse.value.trim(),
          complement: f.f_complement.value.trim() || null,
          code_postal: f.f_code_postal.value.trim(),
          ville: f.f_ville.value.trim(),
          pays: f.f_pays.value,
        } : null,
        quantite: 1,
        site_web: f.site_web.value,
      }).then(function (r) {
        bouton.disabled = false;
        bouton.classList.remove('is-loading');
        if (!r || r.ok !== true) { cle = null; return montrer('panne'); }
        reference = r.commande;
        if (r.paiement === 'recu') { oublierLaCommande(); return allerALaFin(); }
        garderLaCommande();
        ecrire('[data-montant]', euros(r.montant_centimes));
        montrer('carte');
        integrer($('[data-cadre]'), r.url_paiement, $('[data-payer-repli]'), verifier, sonder);
      });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); envoyer(); });
    // Après un paiement manqué : la même clé rend la même commande, et un nouvel essai.
    var reessayer = $('[data-reessayer]');
    if (reessayer) reessayer.addEventListener('click', function () { if (cle) { montrer('coordonnees'); envoyer(); } else commander(); });
  }

  if (racine.dataset.paiement === 'reservation') reservation();
  else if (racine.dataset.paiement === 'seance') seance();
  else if (racine.dataset.paiement === 'inscription') inscription();
  else if (racine.dataset.paiement === 'oracle') oracle();
})();
