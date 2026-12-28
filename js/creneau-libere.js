/*
 * Avancer son rendez-vous sur un créneau libéré (rendez-vous/avancer.html ; gestion,
 * SPEC §14.6.8). Le jeton est après le « # » : il ne part que vers l'API, jamais dans
 * l'adresse gardée ni dans la mesure — on l'ôte de l'adresse dès la lecture.
 *
 * Ouvrir la page ne change rien : elle lit. Seul le bouton « Confirmer le changement »
 * envoie la confirmation, avec une clé tirée une fois : un double clic, ou un envoi
 * répété après une coupure, ne déplace qu'une fois et rend la même réponse.
 *
 * La mesure : deux évènements, sans propriété — ni date, ni identifiant.
 */
(function () {
  'use strict';

  var racine = document.querySelector('[data-creneau-libere]');
  if (!racine) return;
  var API = (racine.dataset.api || 'https://api.luminose.fr').replace(/\/$/, '');

  function $(selecteur) { return racine.querySelector(selecteur); }
  function montrer(nom) {
    Array.prototype.forEach.call(racine.querySelectorAll('[data-vue]'), function (v) {
      v.hidden = v.dataset.vue !== nom;
    });
    var vue = racine.querySelector('[data-vue="' + nom + '"]');
    var titre = vue && vue.querySelector('h1, h2');
    if (titre) { titre.setAttribute('tabindex', '-1'); titre.focus({ preventScroll: true }); }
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
  function mesurer(nom) {
    try { if (window.App && typeof window.App._mesurer === 'function') window.App._mesurer(nom); } catch (e) { /* jamais gênant */ }
  }
  // La barre du parcours : la seconde étape, remplie, une fois le rendez-vous déplacé —
  // comme sur les pages de fin : les traits pleins (la largeur posée sur le premier
  // s'efface), les étapes faites cochées, la dernière en cours.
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

  // « mardi 22 décembre à 14 h 00 », « jeudi 17 décembre à 9 h 30 » — l'heure de Paris.
  function quand(iso) {
    var d = new Date(iso);
    var p = {};
    new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    var heure = Number(p.hour) + ' h ' + p.minute;
    return p.weekday + ' ' + p.day + ' ' + p.month + ' à ' + heure;
  }
  function jourSeul(iso) {
    return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso));
  }
  function duree(min) {
    var h = Math.floor(min / 60), m = min % 60;
    if (!h) return m + ' minutes';
    return h + ' h' + (m ? ' ' + String(m).padStart(2, '0') : '');
  }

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
  function nouvelleCle() {
    var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
    return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(32)), function (o) { return alphabet[o % 64]; }).join('');
  }

  // Le jeton quitte l'adresse, mais l'état de l'historique le garde pour cet onglet : un
  // rechargement redit la même chose au lieu d'annoncer un lien non valable (Florent,
  // 19/12/2026). Il ne part ni dans l'adresse, ni dans la mesure.
  var FORME = /^[A-Za-z0-9._-]{1,512}$/;
  var lu = /^#creneau=([A-Za-z0-9._-]{1,512})$/.exec(location.hash);
  var garde = history.state && typeof history.state.creneau === 'string' && FORME.test(history.state.creneau) ? history.state.creneau : null;
  if (lu) garde = lu[1];
  if (location.hash || garde) history.replaceState(garde ? { creneau: garde } : null, '', location.pathname);
  // Un autre lien ouvert dans le même onglet ne recharge pas la page : on la recharge.
  window.addEventListener('hashchange', function () { if (/^#creneau=/.test(location.hash)) location.reload(); });
  mesurer('Créneau libéré — page ouverte');
  if (!garde) { montrer('invalide'); return; }
  var jeton = garde;
  var actuel = null;

  // Ce que dit la réponse, quel que soit l'appel : la lecture ou la confirmation.
  function afficher(r, apresConfirmation) {
    if (!r) return montrer('panne');
    if (r.ok !== true) return montrer(r.motif === 'lien_invalide' ? 'invalide' : 'panne');
    if (r.actuel) { actuel = r.actuel; ecrire('[data-actuel]', quand(r.actuel)); ecrire('[data-actuel-jour]', jourSeul(r.actuel)); }
    if (r.lieu) ecrire('[data-lieu]', r.lieu);
    if (r.seance) ecrire('[data-seance]', r.seance);
    if (r.duree_min > 0) { ecrire('[data-duree]', duree(r.duree_min)); Array.prototype.forEach.call(racine.querySelectorAll('[data-si-duree]'), function (e) { e.hidden = false; }); }
    if (r.etat === 'propose') {
      ecrire('[data-propose]', quand(r.propose));
      var reglement = $('[data-reglement]');
      if (r.paiement_url) { $('[data-paiement-lien]').href = r.paiement_url; reglement.hidden = false; } else reglement.hidden = true;
      return montrer('propose');
    }
    if (r.etat === 'deplace') {
      var nouveau = quand(r.nouveau);
      ecrire('[data-nouveau]', nouveau.charAt(0).toUpperCase() + nouveau.slice(1));
      terminer();
      if (apresConfirmation) mesurer('Créneau libéré — confirmé');
      return montrer('deplace');
    }
    if (r.etat === 'pris' || r.etat === 'expire' || r.etat === 'change') return montrer(r.etat);
    montrer('panne');
  }

  var cle = null;
  var bouton = $('[data-confirmer]');
  bouton.addEventListener('click', function () {
    if (bouton.disabled) return;
    bouton.disabled = true;
    bouton.classList.add('is-loading');
    cle = cle || nouvelleCle();
    appeler('/v1/creneau-libere/confirmer', { cle: cle, jeton: jeton }).then(function (r) {
      bouton.disabled = false;
      bouton.classList.remove('is-loading');
      afficher(r, true);
    });
  });
  $('[data-garder]').addEventListener('click', function (e) {
    e.preventDefault();
    if (actuel) ecrire('[data-actuel]', quand(actuel));
    montrer('garde');
  });

  appeler('/v1/creneau-libere', { jeton: jeton }).then(function (r) { afficher(r, false); });
})();
