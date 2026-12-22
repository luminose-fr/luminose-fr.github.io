// Garder un créneau ou une place quinze minutes, le temps de finir (Florent, 15/12/2026).
//
// Dès que la personne choisit son créneau — ou le stage —, la page demande à gestion
// de le lui garder : POST /v1/reservation/blocage ou /v1/inscriptions/blocage. Le site tire
// le jeton et le joint à sa demande ; gestion rend l'heure limite, et l'envoi final rend le
// jeton. Le site le connaît donc même si la réponse tarde : sans quoi gestion refuserait le
// créneau à la personne qui le tient (22/12/2026). La demande ne porte
// rien de la personne, et rien ne part de chez gestion : ni agenda, ni alerte, ni message.
//
// Le blocage est un confort, pas une condition : sans réponse de gestion, le parcours
// continue, et l'envoi final vérifiera, comme avant, que le créneau est libre.
(function () {
  'use strict';

  // L'heure limite, à Paris, comme la page l'écrit : « 23 h 14 ».
  function heure(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var p = {};
    new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return Number(p.hour) + ' h ' + p.minute;
  }

  // `chemin` : /v1/reservation/blocage ou /v1/inscriptions/blocage. Rend, par `suite` :
  // { ok: true, blocage, jusqua }, un refus de gestion ({ ok: false, motif }), ou null
  // (pas de réponse — le parcours continue sans).
  function garder(api, chemin, corps, suite) {
    if (!api) return suite(null);
    var abandon = window.AbortController ? new AbortController() : null;
    var delai = setTimeout(function () { if (abandon) abandon.abort(); }, 8000);
    fetch(api.replace(/\/$/, '') + chemin, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corps),
      signal: abandon ? abandon.signal : undefined,
      credentials: 'omit',
    }).then(function (r) {
      return r.status === 200 ? r.json() : null;
    }).then(function (r) {
      clearTimeout(delai);
      if (r && r.ok === true && !/^[A-Za-z0-9_-]{16,64}$/.test(String(r.blocage || ''))) r = null;
      suite(r);
    }).catch(function () {
      clearTimeout(delai);
      suite(null);
    });
  }

  // Le texte qui dit jusqu'à quand, puis — l'heure passée — ce qu'il en est. `quoi` :
  // « Ce créneau » ou « Votre place ». `apresEcheance` est appelé une fois, à l'heure dite.
  // La place d'un stage, en une phrase courte (Florent, 20/12/2026) : « Votre place est
  // gardée jusqu'à 20 h 37. »
  function afficher(element, jusqua, quoi, apresEcheance) {
    if (!element) return;
    clearTimeout(element._luminoseEcheance);
    if (!jusqua) { element.hidden = true; element.textContent = ''; return; }
    var reste = new Date(jusqua).getTime() - Date.now();
    var place = quoi === 'Votre place';
    if (!(reste > 0)) {
      element.textContent = place
        ? 'Votre place n\'est plus gardée : elle reste à vous tant que personne ne la prend.'
        : 'Ce créneau n\'est plus gardé : il reste à vous tant que personne ne le prend.';
      element.hidden = false;
      return;
    }
    element.textContent = place
      ? 'Votre place est gardée jusqu\'à ' + heure(jusqua) + '.'
      : quoi + ' vous est gardé jusqu\'à ' + heure(jusqua) + ', le temps de finir.';
    element.hidden = false;
    element._luminoseEcheance = setTimeout(function () {
      afficher(element, jusqua, quoi, null);
      if (apresEcheance) apresEcheance();
    }, Math.min(reste + 500, 2147483000));
  }

  // Le jeton : 24 caractères au hasard, le même pour tout le parcours (packages/contrat, blocage.ts).
  function tirerJeton() {
    var octets = window.crypto.getRandomValues(new Uint8Array(18));
    return btoa(String.fromCharCode.apply(null, octets)).replace(/\+/g, '-').replace(/\//g, '_');
  }

  window.LuminoseBlocage = { tirerJeton: tirerJeton, garder: garder, afficher: afficher, heure: heure };
})();
