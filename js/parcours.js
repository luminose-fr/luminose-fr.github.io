// L'étapier des parcours (_includes/reservation/parcours.html) : un titre, des étapes,
// une barre. Florent, 16/12/2026 : il doit rester cohérent d'une page à l'autre.
//
// Trois règles :
// 1. Un seul titre, de la première page à la fin : la page du paiement ou du
//    questionnaire, quand elle suit la réservation, reprend celui du rendez-vous.
// 2. Les étapes réelles de la personne : « Paiement » n'est là que si elle règle par
//    carte. Tant que le règlement n'est pas choisi, on compte le parcours le plus long
//    (la page le déclare en entier) ; des espèces retirent l'étape.
// 3. La barre ne recule pas : en changeant de page, les étapes passées restent faites.
//
// Le passage d'une page à l'autre : le titre et les étapes, gardés dans l'onglet
// (sessionStorage) deux heures au plus. Rien de personnel. Une page ouverte seule,
// depuis un lien d'e-mail, n'en trouve pas et garde son propre étapier.
(function () {
  'use strict';

  var CLE = 'luminose_parcours';
  var COCHE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg><span class="is-sr-only">Fait : </span>';

  function liste() { return document.querySelector('.res-parcours'); }
  function traits() { return document.querySelector('.res-parcours-traits'); }
  function surtitre() { return document.querySelector('.res-surtitre'); }

  // Les étapes affichées, et celle en cours (son numéro, à partir de 0).
  function lire() {
    var ol = liste();
    if (!ol) return null;
    var libelles = [];
    var enCours = -1;
    Array.prototype.forEach.call(ol.children, function (li, i) {
      var copie = li.cloneNode(true);
      Array.prototype.forEach.call(copie.querySelectorAll('svg, .is-sr-only'), function (n) { n.remove(); });
      libelles.push(copie.textContent.trim());
      if (li.classList.contains('est-en-cours')) enCours = i;
    });
    return { libelles: libelles, enCours: enCours };
  }

  // Réécrire l'étapier : `enCours` est le numéro de l'étape en cours ; la largeur de son
  // trait (l'avancement dans l'étape) est gardée si elle était déjà posée.
  function rendre(libelles, enCours, largeur) {
    var ol = liste();
    var barre = traits();
    if (!ol || !barre) return;
    var ancien = barre.querySelector('[data-avancement]');
    var garde = largeur || (ancien && ancien.style.width) || '50%';
    var fin = enCours >= libelles.length - 1 && /100/.test(garde);
    barre.innerHTML = libelles.map(function (_, i) {
      var fait = i < enCours || fin;
      return '<span class="res-parcours-trait' + (fait ? ' est-fait' : '') + '"><span' +
        (i === enCours && !fin ? ' data-avancement style="width: ' + garde + '"' : '') + '></span></span>';
    }).join('');
    ol.innerHTML = libelles.map(function (libelle, i) {
      var classe = i < enCours ? 'est-faite' : i === enCours ? 'est-en-cours' : '';
      return '<li' + (classe ? ' class="' + classe + '"' : '') + (i === enCours ? ' aria-current="step"' : '') + '>' +
        (i < enCours ? COCHE : '') + echapper(libelle) + '</li>';
    }).join('');
  }

  function echapper(t) {
    return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  function poserLeSurtitre(texte) {
    var s = surtitre();
    if (!s || !texte) return;
    (s.firstElementChild || s).textContent = texte;
    s.title = texte;
  }

  // Garder l'étapier pour la page suivante (appelé juste avant d'y aller).
  function retenir() {
    var etat = lire();
    var s = surtitre();
    if (!etat) return;
    try {
      sessionStorage.setItem(CLE, JSON.stringify({
        expire: Date.now() + 2 * 3600000,
        surtitre: s ? s.title || s.textContent.trim() : '',
        libelles: etat.libelles,
      }));
    } catch (e) { /* la page suivante garde son propre étapier */ }
  }

  function oublier() {
    try { sessionStorage.removeItem(CLE); } catch (e) { /* rien à effacer */ }
  }

  function garde() {
    try {
      var g = JSON.parse(sessionStorage.getItem(CLE) || 'null');
      if (g && g.expire > Date.now() && Array.isArray(g.libelles)) return g;
    } catch (e) { /* illisible : comme absent */ }
    return null;
  }

  // Reprendre l'étapier de la page précédente, à l'étape `etape` (son libellé). Rien
  // si la page précédente n'en a pas laissé, ou si cette étape n'y figure pas.
  function reprendre(etape) {
    var g = garde();
    if (!g) return false;
    var i = g.libelles.indexOf(etape);
    if (i < 0) return false;
    poserLeSurtitre(g.surtitre);
    rendre(g.libelles, i, i === g.libelles.length - 1 ? '100%' : null);
    var ol = liste();
    if (ol) ol.dataset.libelles = g.libelles.join('|');
    return true;
  }

  // Le règlement choisi (_includes/reservation/reglement.html) : « Paiement » n'est une
  // étape que par carte. La page déclare le parcours le plus long (data-libelles).
  function suivreLeReglement(valeur) {
    var ol = liste();
    if (!ol || !ol.dataset.libelles) return;
    var complet = ol.dataset.libelles.split('|');
    if (complet.indexOf('Paiement') < 0) return;
    var etat = lire();
    var enCours = etat.libelles[etat.enCours];
    var voulues = valeur && valeur !== 'carte'
      ? complet.filter(function (l) { return l !== 'Paiement'; })
      : complet;
    if (voulues.join('|') === etat.libelles.join('|')) return;
    // Réservé par carte, puis passé aux espèces : l'étape en cours s'en va, on est juste avant la fin.
    var place = voulues.indexOf(enCours);
    rendre(voulues, place >= 0 ? place : voulues.length - 2);
  }

  document.addEventListener('change', function (e) {
    var champ = e.target;
    if (champ && champ.name === 'paiement' && champ.type === 'radio' && champ.checked) suivreLeReglement(champ.value);
  });

  // Une page qui suit une autre (data-parcours-etape sur l'étapier) : elle reprend le
  // titre et les étapes, à la sienne. Une fin les oublie ensuite.
  function demarrer() {
    var ol = liste();
    if (!ol) return;
    var etape = ol.dataset.parcoursEtape;
    if (etape && etape !== 'Paiement') {
      reprendre(etape);
      if (ol.dataset.parcoursFin === 'oui') oublier();
    }
    var choisi = document.querySelector('input[name="paiement"]:checked');
    if (choisi) suivreLeReglement(choisi.value);
  }
  // La page est en ordre : elle se montre (_includes/reservation/parcours.html, `attend`).
  function montrerLaPage() { document.documentElement.classList.remove('parcours-attend'); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
  // Les scripts différés passent tous avant DOMContentLoaded, celui-ci souvent le premier :
  // on attend les suivants, qui choisissent l'écran.
  if (document.readyState === 'complete') montrerLaPage();
  else document.addEventListener('DOMContentLoaded', montrerLaPage);

  // Le retour vers la page d'avant (_includes/reservation/retour.html, 17/12/2026) : il
  // fait ce que fait le retour du navigateur. Quand on vient de cette page, on y revient
  // dans l'historique, saisie gardée ; sinon on l'ouvre, et elle reprend ce qu'elle avait
  // gardé dans l'onglet (luminose_reprendre_rdv, lu par js/reservation.js et
  // js/reservation-rdv.js : son brouillon, comme après un retour du navigateur).
  document.addEventListener('click', function (e) {
    var lien = e.target.closest && e.target.closest('a[data-retour-page]');
    if (!lien || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !lien.href) return;
    var vers = new URL(lien.href, location.href);
    var depuis = null;
    try { depuis = document.referrer ? new URL(document.referrer) : null; } catch (erreur) { depuis = null; }
    if (depuis && depuis.origin === location.origin && depuis.pathname === vers.pathname && history.length > 1) {
      e.preventDefault();
      history.back();
      return;
    }
    if (vers.origin === location.origin) {
      try { sessionStorage.setItem('luminose_reprendre_rdv', vers.pathname); } catch (erreur) { /* la page s'ouvre neuve */ }
    }
  });

  window.Parcours = { retenir: retenir, reprendre: reprendre, oublier: oublier, rendre: rendre };
})();
