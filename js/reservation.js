// Questionnaire de santé, un sujet par écran (_includes/reservation/questionnaire.html).
//
// Ce que la page reçoit :
// - de la réservation qui précède (js/reservation-rdv.js), par l'onglet : un repère de la
//   réservation (invitee_uuid), le prénom, le nom, l'e-mail, le téléphone et la civilité —
//   repris à l'arrivée seulement, puis effacés ; jamais par l'adresse ;
// - d'un lien de gestion (e-mail, ou la réservation qui précède) : la référence du
//   questionnaire, après le « # » ; la page demande à gestion si ce lien vaut encore
//   (_includes/reservation/lien-questionnaire.html) ;
// - de la page d'un évènement : son identifiant (notion_page_id), que le script de tête
//   retire de l'adresse et range dans window.luminoseParametres ;
// - la date de la réservation (event_start_time) et son type, qui restent dans l'adresse.
//
// Ce qu'elle garde : les réponses, dans l'onglet (sessionStorage), le temps de la
// saisie — un téléphone recharge volontiers une page quittée un instant pour chercher
// un numéro. Elles sont effacées à l'envoi, et à toute nouvelle arrivée qui n'est pas
// la même réservation : une personne ne retrouve jamais les réponses ni l'identité
// d'une autre. Rien n'est écrit ailleurs (décision du 24/11/2026).
(function () {
  'use strict';

  var form = document.querySelector('[data-questionnaire]');
  if (!form) return;

  function tous(selecteur, racine) {
    return Array.prototype.slice.call((racine || form).querySelectorAll(selecteur));
  }

  var contexte = form.dataset.contexte || 'seance';
  var rendezVous = form.hasAttribute('data-rendez-vous');

  // ——— Une inscription complète, ou rien (Florent, 15/12/2026) ———
  // Quand le questionnaire de santé suit le rendez-vous (data-transmettre-identite), la
  // page du rendez-vous n'envoie rien : elle laisse la réservation dans l'onglet
  // (luminose_reservation_en_attente), et c'est la page du questionnaire qui envoie les
  // deux ensemble, en un seul POST /v1/reservation. Gestion n'enregistre ainsi jamais un
  // rendez-vous sans son questionnaire. Le créneau, lui, est gardé quinze minutes dès
  // qu'il est choisi (js/blocage.js) : personne d'autre ne le prend pendant ce temps.
  var CLE_ATTENTE = 'luminose_reservation_en_attente';
  var differe = rendezVous && form.dataset.transmettreIdentite === 'oui';
  var enAttente = null;
  // Vérifier vient après le questionnaire : l'écran du récapitulatif quitte cette page
  // (détaché, il reste lisible : js/reservation-rdv.js y écrit la date), et la page du
  // questionnaire le reprend, cases comprises (luminose_reservation_en_attente).
  var recapDiffere = null;
  var reglementDiffere = null;
  if (differe) {
    reglementDiffere = form.querySelector('[data-ecran="reglement"]');
    if (reglementDiffere) reglementDiffere.parentNode.removeChild(reglementDiffere);
    recapDiffere = form.querySelector('[data-ecran="recapitulatif"]');
    if (recapDiffere) recapDiffere.parentNode.removeChild(recapDiffere);
  }
  function leRecapitulatif() {
    if (!recapDiffere) return null;
    // Les seules espaces ordinaires se réduisent : une insécable (« 9 h 30 », « 80 € ») se garde.
    var texte = function (el) { return el ? el.textContent.trim().replace(/[ \t\r\n]+/g, ' ') : ''; };
    var lignes = Array.prototype.map.call(recapDiffere.querySelectorAll('.res-recap > div'), function (ligne) {
      var dd = ligne.querySelector('dd');
      var detail = dd && dd.querySelector('.res-recap-detail');
      var principal = dd ? dd.cloneNode(true) : null;
      if (principal && principal.querySelector('.res-recap-detail')) principal.removeChild(principal.querySelector('.res-recap-detail'));
      return { titre: texte(ligne.querySelector('dt')), valeur: texte(principal), detail: texte(detail) };
    });
    var etiquette = function (nom) {
      var champ = recapDiffere.querySelector('input[name="' + nom + '"]');
      return champ ? texte(recapDiffere.querySelector('label[for="' + champ.id + '"]')) : null;
    };
    // Le règlement d'une séance payante : ce qu'elle propose (carte, espèces), et son tarif.
    var reglement = reglementDiffere
      ? Array.prototype.map.call(reglementDiffere.querySelectorAll('input[name="paiement"]'), function (champ) { return champ.value; })
      : null;
    return { lignes: lignes, conditions: etiquette('conditions'), liste_attente: etiquette('liste_attente'), reglement: reglement, montant: recapDiffere.dataset.montant || '' };
  }
  // Le règlement choisi : « carte », « especes », ou rien (pas encore choisi, séance offerte).
  // À distance, seule la carte est possible : la page la pose elle-même, sans rien demander.
  function reglementChoisi() {
    var champ = form.querySelector('input[name="paiement"]:checked, input[name="paiement"][type="hidden"]');
    return champ ? champ.value : '';
  }
  // Le dernier écran suit le règlement : la ligne de la synthèse, le bouton (« Payer 80 €
  // par carte », « Confirmer le rendez-vous ») et ce qui se passe ensuite.
  var REGLEMENTS = { carte: 'Par carte, maintenant', especes: 'En espèces, le jour de la séance' };
  function dernierEcran() { return form.querySelector('[data-ecran="recapitulatif"], [data-ecran="verifier"]'); }
  function suivreLeReglement() {
    var ecran = dernierEcran();
    if (!ecran) return;
    var choix = reglementChoisi();
    var ligne = ecran.querySelector('[data-recap-reglement]');
    if (ligne) ligne.textContent = REGLEMENTS[choix] || '';
    var bouton = ecran.querySelector('.res-nav [type="submit"]');
    if (bouton) bouton.textContent = choix === 'carte' ? 'Payer ' + (ecran.dataset.montant ? ecran.dataset.montant + ' ' : '') + 'par carte' : 'Confirmer le rendez-vous';
    var indice = ecran.querySelector('[data-reglement-carte]');
    if (indice) indice.hidden = choix !== 'carte' || !!dejaReserve;
  }
  form.addEventListener('change', function (e) { if (e.target && e.target.name === 'paiement') suivreLeReglement(); });
  document.addEventListener('DOMContentLoaded', suivreLeReglement);
  // ——— Déjà réservé, par carte (Florent, 21/12/2026) ———
  // La page de Stancer s'ouvre depuis « Vérifiez et confirmez » (22/12/2026). La réservation est faite :
  // il ne reste que cet écran et « Votre règlement », où l'on passe encore aux espèces
  // (POST /v1/paiement-seance/reglement). Rechargée, ou revenue de la page de
  // Stancer, la page reprend là. Toute autre arrivée oublie cette réservation et repart
  // de zéro.
  var dejaReserve = null;
  (function () {
    var nav = (window.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
    try {
      var faite = JSON.parse(sessionStorage.getItem('luminose_rdv_carte') || 'null');
      if (!faite || faite.page !== location.pathname || !faite.url) return;
      if (faite.expire > Date.now() && (nav.type === 'reload' || nav.type === 'back_forward')) { dejaReserve = faite; return; }
      sessionStorage.removeItem('luminose_rdv_carte');
      sessionStorage.removeItem('luminose_questionnaire:' + location.pathname);
      if (faite.attente) sessionStorage.removeItem(CLE_ATTENTE);
    } catch (e) { /* sans stockage, rien n'a été gardé */ }
  })();
  if (!rendezVous) {
    try {
      var lueEnAttente = JSON.parse(sessionStorage.getItem(CLE_ATTENTE) || 'null');
      if (lueEnAttente && lueEnAttente.page === location.pathname && lueEnAttente.reservation && lueEnAttente.retour) enAttente = lueEnAttente;
    } catch (e) { /* sans stockage, le questionnaire part seul, comme avant */ }
  }

  // ——— L'adresse de facturation (Florent, 21/12/2026) ———
  // Une fois, sur l'écran qui suit les coordonnées (_includes/reservation/facturation.html),
  // pour toute séance payante et tout stage, quel que soit le règlement. En quittant les
  // coordonnées, on demande à gestion s'il la connaît (POST /v1/adresse/connue) : il ne
  // répond que oui ou non, jamais l'adresse. Sans réponse, l'écran s'affiche.
  var ecranFacturation = form.querySelector('[data-ecran="facturation"]');
  var adresseADemander = null;
  var identiteVerifiee = null;
  var enVerification = false;
  function lu(nom) {
    var champ = form.elements[nom];
    return champ ? String(champ.value || '').trim() : '';
  }
  // Les coordonnées que l'écran vient de saisir : celles du rendez-vous (identite[…]) ou
  // celles de l'inscription à un stage (coordonnees_participant[…]).
  function identitePourLAdresse() {
    var rdv = !!form.elements['identite[prenom]'];
    var p = rdv ? 'identite' : 'coordonnees_participant';
    var civ = lu(rdv ? 'identite[civilite]' : 'coordonnees_participant[genre]');
    return {
      civilite: civ === 'Mme' || civ === 'M.' ? civ : null,
      prenom: lu(p + '[prenom]'),
      nom: lu(p + '[nom]'),
      email: lu(p + '[email]'),
      telephone: lu(p + '[telephone]') || null,
    };
  }
  // L'adresse saisie sur l'écran, complète, ou rien (l'écran sauté : gestion la connaît).
  function adresseDeFacturation() {
    if (!ecranFacturation || adresseADemander === false) return null;
    var a = { adresse: lu('facturation[adresse]'), code_postal: lu('facturation[code_postal]'), ville: lu('facturation[ville]'), pays: lu('facturation[pays]') || 'FR' };
    return a.adresse && a.code_postal && a.ville ? a : null;
  }
  // Déjà donnée dans ce parcours (ici, ou sur la page du rendez-vous qui précède ce
  // questionnaire) : l'écran d'adresse du questionnaire de santé ne la redemande pas.
  function adresseDejaDonnee() {
    return !!(adresseDeFacturation() || (enAttente && enAttente.reservation && enAttente.reservation.adresse));
  }
  // ——— Ce que Gestion a déjà ne se redemande pas (Florent, 26/12/2026) ———
  // En oui ou non, jamais une valeur : l'adresse, un breathwork déjà fait avec Florent, la
  // date de naissance (d'une personne majeure), la profession, la personne de confiance.
  // Su par les coordonnées saisies (verifierLAdresse), par la page du rendez-vous qui
  // précède, ou par le lien d'un e-mail (etatDuLien) — qui connaît aussi l'identité.
  // Non, ou sans réponse : on demande.
  var connu = (enAttente && enAttente.connu) || {};
  // Le questionnaire part alors sans adresse, et celle de la fiche reste.
  function adresseConnueDeGestion() {
    return ecranFacturation ? adresseADemander === false : !!connu.adresse;
  }

  // ——— La mesure des étapes (Mixpanel) ———
  // Tout passe par la fonction de mesure du site (App._mesurer, js/luminose.js), qui
  // nettoie les adresses et ne part qu'en production. Ce qui part : le parcours, le type de
  // rendez-vous, le nom technique de l'écran, son rang, le sens ; un délai en jours ; un
  // motif de refus. Jamais une réponse, un libellé de question, une date ou une heure, une
  // identité, la référence rendue par l'API ni un identifiant de clic. Les maquettes ne
  // mesurent rien.
  var PARCOURS = { 'rendez-vous': 'rendez-vous', decouverte: 'decouverte', groupe: 'inscription', seance: 'questionnaire', journee: 'questionnaire' };
  var parcours = form.dataset.parcours || PARCOURS[contexte] || 'questionnaire';
  // Le type : celui du formulaire de rendez-vous, ou celui que la réservation passe au
  // questionnaire qui la suit (?type=…).
  var typeRdv = form.dataset.type || new URLSearchParams(location.search).get('type') || '';
  if (!/^[a-z_]{1,40}$/.test(typeRdv)) typeRdv = '';
  var maquette = /^maquette/.test(String((window.luminosePage || {}).section || ''));
  // Les modes que le type impose, quand la personne n'a pas à choisir.
  var MODES = { rencontre_breathwork: 'visio', seance_distance: 'visio', seance: 'sur_place', seance_enfant: 'sur_place', seance_breathwork: 'sur_place' };

  function mesurerEtape(nom, proprietes) {
    if (maquette) return;
    var tout = { parcours: parcours };
    if (typeRdv) tout.type_rdv = typeRdv;
    Object.keys(proprietes || {}).forEach(function (cle) { tout[cle] = proprietes[cle]; });
    function envoyer() {
      try { if (window.App && typeof window.App._mesurer === 'function') window.App._mesurer(nom, tout); } catch (e) { /* la mesure ne gêne jamais le parcours */ }
    }
    // Ce script tourne avant js/luminose.js : avant son démarrage, on attend.
    if (window.App && window.App._config && window.App._config.environment) envoyer();
    else document.addEventListener('DOMContentLoaded', envoyer);
  }

  // Le jour, à Paris, d'un instant : « aaaa-mm-jj ».
  function jourDeParis(instant) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
  }
  function joursEntre(de, a) {
    var t = function (j) { return Date.UTC(+j.slice(0, 4), +j.slice(5, 7) - 1, +j.slice(8, 10)); };
    return Math.round((t(a) - t(de)) / 86400000);
  }
  var ecrans = tous('[data-ecran]');
  // ——— Le retour, en haut (_includes/reservation/retour.html, Florent, 17/12/2026) ———
  // Un seul retour par écran, au-dessus du titre. Vers l'écran d'avant de la même page :
  // le bouton de l'écran (data-retour), au nom de l'écran effectivement vu juste avant.
  // Vers la page d'avant, sur le premier écran : le lien de la page (data-retour-page),
  // quand elle est connue. Il fait ce que fait le retour du navigateur.
  var lienPage = form.querySelector('[data-retour-page]');
  function poserLeLien(adresse, libelle) {
    if (!lienPage || !adresse) return;
    lienPage.setAttribute('href', adresse);
    lienPage.querySelector('[data-retour-libelle]').textContent = libelle;
  }
  var annonce = form.querySelector('[data-annonce]');
  var sansMouvement = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DUREE = sansMouvement ? 0 : 180;
  var courant = null;
  var enTransition = false;
  var minuterie = null;
  var enEnvoi = false;
  var envoye = false;
  var numeroCommande = null;

  // ——— Ce qui reste dans l'onglet pendant la saisie ———
  var CLE = 'luminose_questionnaire:' + location.pathname;
  function lire() {
    try { return JSON.parse(sessionStorage.getItem(CLE) || 'null'); } catch (e) { return null; }
  }
  function oublier() {
    try { sessionStorage.removeItem(CLE); } catch (e) { /* sans stockage, rien à effacer */ }
  }

  // ——— Qui arrive, et d'où ———
  var recus = {};
  Object.keys(window.luminoseParametres || {}).forEach(function (cle) { recus[cle] = window.luminoseParametres[cle]; });
  // L'identité que la réservation qui précède a laissée pour cette page (js/reservation-rdv.js) :
  // reprise une fois, effacée aussitôt. Elle ne passe jamais par l'adresse.
  var depuisLaReservation = false;
  try {
    var laissee = JSON.parse(sessionStorage.getItem('luminose_reservation_identite') || 'null');
    sessionStorage.removeItem('luminose_reservation_identite');
    if (laissee && laissee.page === location.pathname && laissee.expire > Date.now() && laissee.valeurs) {
      ['invitee_uuid', 'invitee_first_name', 'invitee_last_name', 'invitee_email', 'text_reminder_number', 'invitee_civilite'].forEach(function (cle) {
        if (laissee.valeurs[cle]) recus[cle] = String(laissee.valeurs[cle]);
      });
      depuisLaReservation = true;
    }
  } catch (e) { /* sans stockage, l'identité est demandée */ }
  var adresse = new URLSearchParams(location.search);
  // Le lien d'un questionnaire (envoyé par gestion) porte sa référence après le # :
  // lue une fois et retirée aussitôt de l'adresse. L'état de l'historique la garde pour cet
  // onglet, comme les liens de paiement et de créneau (Florent, 19/12/2026) : sans elle, une
  // page rechargée envoyait un questionnaire sans sa séance, et la personne n'en savait rien
  // (essais du 25/12/2026). Jamais dans le stockage de l'onglet (gestion, §14.5).
  var gardee = history.state && history.state.questionnaire;
  var reference = typeof gardee === 'string' && /^[A-Za-z0-9._-]{1,512}$/.test(gardee) ? gardee : null;
  var marque = /^#(?:r=)?([A-Za-z0-9._-]{1,512})$/.exec(location.hash);
  if (marque) {
    reference = marque[1];
    try { history.replaceState({ questionnaire: reference }, '', location.pathname + location.search); } catch (e) { /* l'adresse garde le jeton ; il ne part nulle part ailleurs */ }
  }
  // Un autre lien ouvert dans le même onglet ne recharge pas la page : on la recharge, sans les réponses de l'autre.
  window.addEventListener('hashchange', function () { if (/^#r=/.test(location.hash)) { oublier(); envoye = true; location.reload(); } });
  // Le lien d'un e-mail (une séance posée dans gestion) : le questionnaire part seul, pour
  // cette séance-là, jamais joint à une réservation restée dans l'onglet.
  if (reference) enAttente = null;
  tous(enAttente ? '[data-sans-attente]' : '[data-si-attente]').forEach(function (el) { el.parentNode.removeChild(el); });
  // Le questionnaire qui suit le rendez-vous : rien n'est encore réservé, la page du
  // rendez-vous est l'étape d'avant, sur l'écran qu'on y a quitté. Ouvert par le lien d'un
  // e-mail, il n'a rien avant : pas de retour.
  if (enAttente) poserLeLien(enAttente.retour, enAttente.nomRetour || 'Vos coordonnées');
  if (enAttente) {
    // Le récapitulatif de la page du rendez-vous, et ses cases : l'écran « Vérifiez et confirmez ».
    var recap = enAttente.recapitulatif || { lignes: [] };
    var liste = form.querySelector('[data-attente-recap]');
    if (liste) {
      var ajouter = function (titre, valeur, detail) {
        var div = document.createElement('div');
        var dt = document.createElement('dt'); dt.textContent = titre;
        var dd = document.createElement('dd'); dd.textContent = valeur;
        if (detail) { var s = document.createElement('span'); s.className = 'res-recap-detail'; s.textContent = detail; dd.appendChild(s); }
        div.appendChild(dt); div.appendChild(dd); liste.appendChild(div);
      };
      (recap.lignes || []).forEach(function (l) { if (l.titre) ajouter(l.titre, l.valeur, l.detail); });
    }
    // Le règlement : l'écran de la page du rendez-vous, avec les seuls choix qu'elle proposait.
    var choixReglement = recap.reglement || [];
    var ecranReglement = form.querySelector('[data-ecran="reglement"]');
    var ecranVerifier = form.querySelector('[data-ecran="verifier"]');
    if (recap.montant && ecranVerifier) ecranVerifier.dataset.montant = recap.montant;
    if (ecranReglement && !choixReglement.length) ecranReglement.parentNode.removeChild(ecranReglement);
    else if (ecranReglement) ecranReglement.querySelector('[data-a-regler]').textContent = recap.montant || '';
    if (liste) Array.prototype.forEach.call(liste.querySelectorAll('dt'), function (dt) {
      if (dt.textContent === 'Règlement') dt.nextElementSibling.setAttribute('data-recap-reglement', '');
    });
    [['[data-attente-conditions]', recap.conditions], ['[data-attente-liste]', recap.liste_attente]].forEach(function (c) {
      var bloc = form.querySelector(c[0]);
      if (!bloc) return;
      if (!c[1]) return bloc.parentNode.removeChild(bloc);
      bloc.querySelector('label').textContent = c[1];
    });
    // Un rendez-vous offert : aucune case à cocher, pas de carte vide.
    var cartesCases = form.querySelector('[data-ecran="verifier"] [data-avant-envoi]');
    if (cartesCases && !cartesCases.querySelector('.res-declaration')) cartesCases.parentNode.removeChild(cartesCases);
    // Le questionnaire n'envoie plus : « Continuer » mène à la vérification, qui réserve.
    tous('[data-ecran]:not([data-ecran="verifier"]) .res-nav [type="submit"]').forEach(function (b) { b.textContent = 'Continuer'; });
    if (window.LuminoseBlocage && enAttente.jusqua) {
      tous('[data-rdv-garde]').forEach(function (el, i) {
        window.LuminoseBlocage.afficher(el, enAttente.jusqua, 'Ce créneau', i === 0 ? function () { mesurerEtape('Blocage expiré', { quoi: 'creneau' }); } : null);
      });
    }
  }
  var entree = (window.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
  // Rechargement, ou retour par l'historique : c'est la même personne, sur la même page.
  // Le dernier écran de la page du rendez-vous mène au questionnaire : il le dit.
  if (differe) {
    try {
      var suiteDesEcrans = actifs();
      var bouton = suiteDesEcrans.length && suiteDesEcrans[suiteDesEcrans.length - 1].querySelector('.res-nav [data-suivant]');
      if (bouton) bouton.textContent = 'Continuer vers le questionnaire';
    } catch (e) { /* le libellé reste « Continuer » */ }
  }
  // Ou retour depuis le questionnaire, le créneau pris entre-temps (js/reservation-rdv.js).
  // Le lien de retour de la page suivante, quand il n'a pas pu revenir dans l'historique
  // (js/parcours.js) : la même personne revient, comme par le retour du navigateur. La page
  // du rendez-vous le lit elle-même (js/reservation-rdv.js, form.dataset.reprise).
  if (!rendezVous) {
    try {
      if (sessionStorage.getItem('luminose_reprendre_rdv') === location.pathname) {
        sessionStorage.removeItem('luminose_reprendre_rdv');
        form.dataset.reprise = 'oui';
      }
    } catch (e) { /* sans stockage, rien à reprendre */ }
  }
  var retourSurLaPage = entree.type === 'reload' || entree.type === 'back_forward' || form.dataset.reprise === 'oui';
  var arrivee = {
    uuid: recus.invitee_uuid || '',
    prenom: recus.invitee_first_name || '',
    nom: recus.invitee_last_name || '',
    email: recus.invitee_email || '',
    telephone: recus.text_reminder_number || '',
    // Choisie au rendez-vous (js/reservation-rdv.js) : Mme, M. ou Autre, rien d'autre.
    civilite: ['Mme', 'M.', 'Autre'].indexOf(recus.invitee_civilite) >= 0 ? recus.invitee_civilite : '',
    journee: recus.notion_page_id || ''
  };
  var arriveAvecDesDonnees = Object.keys(arrivee).some(function (cle) { return arrivee[cle]; });
  var brouillon = lire();
  var reservation;
  if (arriveAvecDesDonnees) {
    // La même réservation rouverte garde son brouillon ; toute autre arrivée repart de zéro.
    if (brouillon && brouillon.reservation && arrivee.uuid && brouillon.reservation.uuid === arrivee.uuid) {
      reservation = brouillon.reservation;
    } else {
      brouillon = null;
      reservation = arrivee;
    }
  } else if (retourSurLaPage && brouillon) {
    reservation = brouillon.reservation || arrivee;
  } else {
    // Une arrivée sans rien (lien nu, adresse tapée) ne reprend jamais ce qu'une
    // réservation précédente a laissé dans l'onglet.
    brouillon = null;
    reservation = arrivee;
  }
  if (!brouillon) {
    oublier();
    // Le navigateur peut avoir remis de lui-même d'anciennes valeurs dans les champs
    // (retour par l'historique après un envoi) : sans brouillon, on repart de rien.
    form.reset();
  }

  // La trace que lit la page de fin (_includes/reservation/fin-garde.html).
  function marquerLaFin() {
    try { sessionStorage.setItem('luminose_fin', 'oui'); } catch (e) { /* sans stockage, la page de fin reste ouverte à tous */ }
  }

  function nouvelIdentifiant() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'e-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }
  // Un identifiant par envoi : un double appui ou une relance ne crée pas deux questionnaires.
  var envoiId = (brouillon && brouillon.envoiId) || nouvelIdentifiant();

  // Ce que la réservation apporte au formulaire : rejoué après toute remise à zéro.
  function poserLaReservation() {
    if (form.elements.envoi_id) form.elements.envoi_id.value = envoiId;
    if (form.elements.invitee_uuid) form.elements.invitee_uuid.value = reservation.uuid;
    if (contexte === 'seance' || contexte === 'decouverte') {
      ['prenom', 'nom', 'email', 'telephone'].forEach(function (cle) {
        var champ = form.querySelector('[data-identite="' + cle + '"] input');
        if (champ && reservation[cle]) champ.value = reservation[cle];
      });
    }
    var choixCivilite = form.elements['coordonnees_participant[genre]'];
    if ((contexte === 'seance' || contexte === 'decouverte') && choixCivilite && reservation.civilite) choixCivilite.value = reservation.civilite;
    tous('input[name="notion_page_id"][type="radio"]').forEach(function (radio) {
      if (reservation.journee && radio.value === reservation.journee) radio.checked = true;
    });
  }
  poserLaReservation();

  // ——— Les réponses déjà données, si la page a été rechargée ———
  function cleDe(champ) {
    return champ.name || (champ.dataset.datePartie ? 'date:' + champ.id : '');
  }
  function champsARetenir() {
    return tous('input, select, textarea').filter(function (c) { return c.type !== 'hidden' && cleDe(c); });
  }
  // Et ce que Gestion a dit connaître : une page rechargée ne le redemande pas non plus.
  if (brouillon && brouillon.connu) {
    connu = brouillon.connu;
    if (typeof brouillon.adresseADemander === 'boolean') adresseADemander = brouillon.adresseADemander;
    identiteVerifiee = brouillon.identiteVerifiee || null;
  }
  if (brouillon && brouillon.reponses) {
    champsARetenir().forEach(function (c) {
      var cle = cleDe(c);
      if (!(cle in brouillon.reponses)) return;
      if (c.type === 'radio') c.checked = brouillon.reponses[cle] === c.value;
      else if (c.type === 'checkbox') c.checked = !!brouillon.reponses[cle];
      else c.value = brouillon.reponses[cle];
    });
  }

  var enregistrementPrevu = null;
  function enregistrer() {
    if (envoye) return;
    var reponses = {};
    champsARetenir().forEach(function (c) {
      if (c.type === 'radio') { if (c.checked) reponses[cleDe(c)] = c.value; }
      else if (c.type === 'checkbox') reponses[cleDe(c)] = c.checked;
      else reponses[cleDe(c)] = c.value;
    });
    try {
      sessionStorage.setItem(CLE, JSON.stringify({
        reservation: reservation,
        reponses: reponses,
        ecran: courant ? courant.dataset.ecran : '',
        envoiId: envoiId,
        connu: connu,
        adresseADemander: adresseADemander,
        identiteVerifiee: identiteVerifiee
      }));
    } catch (e) { /* sans stockage, les réponses vivent le temps de la page */ }
  }
  function prevoirEnregistrement() {
    clearTimeout(enregistrementPrevu);
    enregistrementPrevu = setTimeout(enregistrer, 250);
  }

  // ——— Ce qui vient d'être réservé, sur le premier écran seulement ———
  var zoneReservation = form.querySelector('[data-reservation]');
  if (zoneReservation) {
    var debut = adresse.get('event_start_time');
    var date = debut ? new Date(debut) : null;
    if (date && !isNaN(date)) {
      var jour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).format(date);
      var heures = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: 'Europe/Paris' }).format(date).split(':');
      var heure = Number(heures[0]) + ' h ' + heures[1];
      zoneReservation.querySelector('[data-reservation-date]').textContent = insecables(jour.charAt(0).toUpperCase() + jour.slice(1) + ', à ' + heure);
    }
    // Le nom de la réservation est dit une fois : on sait pour qui l'on répond.
    zoneReservation.querySelector('[data-reservation-nom]').textContent = (reservation.prenom + ' ' + reservation.nom).trim();
    zoneReservation.hidden = !zoneReservation.textContent.trim();
  }

  // ——— Vérification, à l'endroit où l'erreur se corrige ———
  var formats = {
    // L'adresse et le numéro : la règle est dans la page, l'attribut `pattern` (_data/formats.yml).
    email: function (v, champ) { return champ.checkValidity(); },
    telephone: function (v, champ) { return champ.checkValidity(); },
    // Le contrôle du code postal de la page de paiement (payer-seance.html), à l'identique.
    // Au moins une lettre ou un chiffre : « -- » n'est pas un code postal (19/12/2026).
    codePostal: function (v) { return /^(?=.*[A-Za-z0-9])[A-Za-z0-9 \-]{2,12}$/.test(v); }
  };

  function deuxChiffres(n) { return (n < 10 ? '0' : '') + n; }

  // La date de naissance : trois champs, une vraie date du calendrier, et l'âge.
  function lireDate(bloc) {
    var p = {};
    tous('[data-date-partie]', bloc).forEach(function (c) { p[c.dataset.datePartie] = c.value.trim(); });
    if (!/^\d{1,2}$/.test(p.jour) || !/^\d{1,2}$/.test(p.mois) || !/^\d{4}$/.test(p.annee)) return null;
    var j = Number(p.jour), m = Number(p.mois), a = Number(p.annee);
    var d = new Date(a, m - 1, j);
    var aujourdhui = new Date();
    if (d.getFullYear() !== a || d.getMonth() !== m - 1 || d.getDate() !== j || d > aujourdhui || a < 1900) return null;
    var age = aujourdhui.getFullYear() - a;
    if (aujourdhui.getMonth() < m - 1 || (aujourdhui.getMonth() === m - 1 && aujourdhui.getDate() < j)) age -= 1;
    return { texte: deuxChiffres(j) + '/' + deuxChiffres(m) + '/' + a, age: age };
  }

  function reponduOuiA(noms) {
    return tous('input[type="radio"]:checked').some(function (r) {
      return !r.disabled && r.value === 'oui' && noms.indexOf(r.name) >= 0;
    });
  }

  // Une mise à jour ne demande que ce qui a changé : vide, un champ reste tel que Gestion
  // l'a. L'adresse et la personne de confiance vont d'un bloc : entamées, elles se complètent.
  // Ce que Gestion n'a pas, lui, se donne toujours.
  function laisseVide(bloc) {
    var ecran = bloc.closest('[data-si-coordonnees]');
    if (!ecran || !miseAJour() || ('date' in bloc.dataset && naissanceInconnue())) return false;
    if ('profession' in bloc.dataset ? manque('profession') : manque(ecran.dataset.ecran)) return false;
    return !tous('input, select, textarea', ecran.dataset.ecran === 'vous' ? bloc : ecran).some(function (c) {
      return c.type !== 'hidden' && !c.disabled && (c.type === 'radio' || c.type === 'checkbox' ? c.checked : c.value.trim());
    });
  }

  // '' si le bloc est en règle ; sinon true, ou le message propre à ce cas.
  function erreurDe(bloc) {
    if (laisseVide(bloc)) {
      if ('date' in bloc.dataset) bloc.querySelector('[data-date-valeur]').value = '';
      return '';
    }
    if ('date' in bloc.dataset) {
      var d = lireDate(bloc);
      bloc.querySelector('[data-date-valeur]').value = d ? d.texte : '';
      if (!d) return bloc.dataset.erreurFormat;
      if (d.age < Number(bloc.dataset.ageMinimum || 0)) return bloc.dataset.erreurAge;
      return '';
    }
    var champs = tous('input, select, textarea', bloc).filter(function (c) { return !c.disabled && c.type !== 'hidden'; });
    if (!champs.length) return '';
    if (champs[0].type === 'radio') return champs.some(function (c) { return c.checked; }) ? '' : true;
    if (champs[0].type === 'checkbox') return champs[0].checked ? '' : true;
    var valeur = champs[0].value.trim();
    if (!valeur) {
      if ('facultatif' in bloc.dataset) return '';
      if (bloc.dataset.requisSi) return reponduOuiA(bloc.dataset.requisSi.split(',')) ? true : '';
      return true;
    }
    var format = champs[0].dataset.format;
    return !format || formats[format](valeur, champs[0]) ? '' : true;
  }

  // L'erreur s'affiche avec les moyens du site (.is-danger sur le champ, une aide
  // .help.is-danger dessous) et se dit aux lecteurs d'écran : le champ, ou le groupe de
  // réponses, est marqué invalide et relié à son message.
  tous('.res-erreur').forEach(function (message, i) { message.id = 'res-erreur-' + (i + 1); });

  function marquer(bloc, erreur) {
    var enErreur = !!erreur;
    var message = bloc.querySelector('.res-erreur');
    if (message && typeof erreur === 'string') message.textContent = erreur;
    bloc.classList.toggle('est-en-erreur', enErreur);
    // L'âge minimum : l'invitation à appeler accompagne ce refus-là, et lui seul.
    var ageRefus = bloc.dataset.erreurAge && bloc.parentElement.querySelector('[data-age-refus]');
    if (ageRefus) ageRefus.hidden = !enErreur || erreur !== bloc.dataset.erreurAge;
    var cibles = bloc.getAttribute('role') === 'radiogroup' ? [bloc] : tous('input:not([type="hidden"]), select, textarea', bloc);
    tous('input:not([type="hidden"]), select, textarea', bloc).forEach(function (champ) {
      champ.classList.toggle('is-danger', enErreur);
    });
    cibles.forEach(function (cible) {
      if (!('decrit' in cible.dataset)) cible.dataset.decrit = cible.getAttribute('aria-describedby') || '';
      var decrit = cible.dataset.decrit + (enErreur && message ? ' ' + message.id : '');
      if (decrit.trim()) cible.setAttribute('aria-describedby', decrit.trim());
      else cible.removeAttribute('aria-describedby');
      if (enErreur) cible.setAttribute('aria-invalid', 'true');
      else cible.removeAttribute('aria-invalid');
    });
  }

  // Sans « montrer », la vérification ne touche pas à l'affichage : elle sert à savoir
  // si un écran déjà passé est toujours en règle.
  function verifier(ecran, montrerLesErreurs) {
    var premier = null;
    tous('[data-requis]', ecran).forEach(function (bloc) {
      if (bloc.closest('[hidden]') && bloc.closest('[hidden]') !== ecran) return;
      var erreur = erreurDe(bloc);
      if (montrerLesErreurs) marquer(bloc, erreur);
      if (erreur && !premier) premier = bloc;
    });
    if (premier && montrerLesErreurs) {
      premier.scrollIntoView({ block: 'center' });
      var champ = premier.querySelector('input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])');
      if (champ) champ.focus({ preventScroll: true });
    }
    return !premier;
  }

  // L'erreur disparaît dès que la réponse est donnée.
  function effacer(e) {
    var bloc = e.target.closest('[data-requis]');
    if (!bloc || !bloc.classList.contains('est-en-erreur')) return;
    marquer(bloc, erreurDe(bloc));
  }

  // La date : des chiffres seulement, et le champ suivant quand celui-ci est plein.
  form.addEventListener('input', function (e) {
    var partie = e.target.dataset && e.target.dataset.datePartie;
    if (!partie) return;
    var chiffres = e.target.value.replace(/\D/g, '');
    if (chiffres !== e.target.value) e.target.value = chiffres;
    if (chiffres.length === e.target.maxLength && e.inputType && e.inputType.indexOf('insert') === 0) {
      var parties = tous('[data-date-partie]', e.target.closest('[data-date]'));
      var suivante = parties[parties.indexOf(e.target) + 1];
      if (suivante) suivante.focus();
    }
  });
  form.addEventListener('input', effacer);
  // Trop jeune : dit dès que la date est complète, avant le bouton.
  form.addEventListener('input', function (e) {
    var bloc = e.target.closest('[data-date]');
    if (!bloc || bloc.classList.contains('est-en-erreur')) return;
    var erreur = lireDate(bloc) ? erreurDe(bloc) : '';
    if (erreur) marquer(bloc, erreur);
  });
  form.addEventListener('change', effacer);
  form.addEventListener('input', prevoirEnregistrement);
  form.addEventListener('change', prevoirEnregistrement);

  function ecranNomme(nom) {
    return ecrans.filter(function (e) { return e.dataset.ecran === nom; });
  }

  // ——— Les coordonnées que la réservation porte déjà ne sont pas redemandées ———
  // Juste après une réservation sur le site, le nom et l'e-mail ne sont jamais demandés :
  // la séance les porte, et gestion rattache le questionnaire par sa référence. Seul le
  // téléphone peut manquer.
  // Sans repère de réservation — lien d'un e-mail, inscription à une journée — tout est demandé.
  var identite = ecranNomme('identite')[0];
  if (identite && (contexte === 'seance' || contexte === 'decouverte')) {
    var aDemander = 0;
    ['prenom', 'nom', 'email', 'telephone'].forEach(function (cle) {
      var bloc = identite.querySelector('[data-identite="' + cle + '"]');
      var champ = bloc.querySelector('input');
      var connu = !!reservation[cle] && !erreurDe(bloc);
      if (connu || (reservation.uuid && cle !== 'telephone')) {
        bloc.hidden = true;
        // Un champ resté vide n'est pas envoyé : gestion lit l'identité sur la séance.
        if (!connu) champ.disabled = true;
      } else {
        aDemander += 1;
      }
    });
    if (!aDemander) identite.dataset.inactif = '';
  }

  // La civilité choisie au rendez-vous n'est pas redemandée : le champ garde sa valeur
  // et part comme avant, quand l'écran où il se trouve est actif.
  var civiliteConnue = (contexte === 'seance' || contexte === 'decouverte') && !!reservation.civilite;

  // ——— La journée déjà choisie sur la page d'un évènement ———
  // Le bouton « S'inscrire » d'une page d'évènement porte ?notion_page_id=<id>
  // (_plugins/page_drop.rb). Reçue ainsi, la date est retenue : l'écran du choix
  // disparaît, et l'inscription commence par les coordonnées, qui la rappellent (Florent,
  // 20/12/2026). Sans identifiant, ou si la date n'est plus proposée, le choix reste à faire.
  var journee = ecranNomme('journee')[0];
  var dateRappelee = form.querySelector('[data-journee-libelle]');
  var rappelerLaDate = function (radio) {
    if (!dateRappelee || !radio) return;
    dateRappelee.textContent = radio.dataset.libelle;
    dateRappelee.hidden = false;
  };
  // Un stage offert n'a ni facture ni remboursement : ces phrases-là se retirent (27/12/2026).
  var direLePrix = function (radio) {
    tous('[data-si-stage-payant]').forEach(function (el) { el.hidden = !!radio && 'offert' in radio.dataset; });
  };
  if (journee) {
    var retenue = null;
    tous('input[name="notion_page_id"]', journee).forEach(function (radio) {
      if (reservation.journee && radio.value === reservation.journee) retenue = radio;
    });
    if (retenue) journee.dataset.inactif = '';
    rappelerLaDate(retenue);
    direLePrix(retenue);
    // Le sur-titre de l'inscription : l'évènement et sa date, dès qu'elle est connue
    // (06/12/2026) ; « Inscription » avant : « Journée de breathwork holotropique — samedi
    // 30 janvier ». Le script de la page (inscription-suite.html) le pose déjà au premier
    // affichage ; ceci vaut pour une date choisie sur la page (maquettes).
    var poserLeSurtitre = function (radio) {
      var surtitre = document.querySelector('.res-surtitre');
      if (!surtitre || !radio || !radio.dataset.surtitre) return;
      // Écrit à la construction (filtre datesCourtes, _plugins/french_dates.rb).
      var texte = radio.dataset.surtitre;
      surtitre.firstElementChild.textContent = texte;
      surtitre.title = texte;
    };
    poserLeSurtitre(retenue);
    // L'inscription ouverte depuis la page du stage : le retour y mène. « Le stage », et
    // non son nom, déjà écrit dans le ciel (20/12/2026).
    if (retenue && retenue.dataset.adresse) poserLeLien(retenue.dataset.adresse, 'Le stage');
    tous('input[name="notion_page_id"]', journee).forEach(function (radio) {
      radio.addEventListener('change', function () { if (radio.checked) { poserLeSurtitre(radio); rappelerLaDate(radio); direLePrix(radio); } });
    });
  }

  // Les insécables d'une date et d'une heure (Florent, 17/12/2026) : « 9 h 30 », « 18 h »
  // et « 21 décembre » ne se coupent pas en fin de ligne.
  function insecables(texte) {
    return String(texte)
      .replace(/(^|\D)1 (?=(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\b)/gi, '$11er\u00a0')
      .replace(/(\d) h (?=\d)/g, '$1\u00a0h\u00a0')
      .replace(/(\d) h\b/g, '$1\u00a0h')
      .replace(/(\d) (?=(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\b)/gi, '$1\u00a0');
  }

  // ——— La version, et la suite d'écrans qui en découle ———
  function version() {
    if (form.dataset.versionFixe) return form.dataset.versionFixe;
    var choix = form.querySelector('input[name="version"]:checked');
    return choix ? choix.value : '';
  }

  // « Oui, je les mets à jour » : seul ce qui a changé se remplit.
  function miseAJour() { return version() === 'suivi' && reprise() === 'mettre-a-jour'; }

  // « J'en ai déjà fait avec vous », mais Gestion ne reconnaît pas la personne, ou ne la sait pas majeure :
  // sa date de naissance se demande, même si « rien n'a changé » (Florent, 27/12/2026). Sans
  // elle, l'âge minimum et l'autorisation parentale se contournaient d'une réponse.
  function naissanceInconnue() { return version() === 'suivi' && !connu.naissance; }

  // Un filet (Florent, 27/12/2026) : Gestion reconnaît une personne qui a déjà pratiqué, mais
  // sa fiche n'a pas l'adresse, la profession ou la personne de confiance. L'information se
  // demande même si « rien n'a changé », et complète la fiche. Une personne que Gestion ne
  // reconnaît pas n'est pas concernée : on ne sait pas ce qui manque.
  function manque(quoi, v) {
    if ((v || version()) !== 'suivi' || !(connu.pratique || connu.identite)) return false;
    if (quoi === 'adresse') return !adresseConnueDeGestion() && !adresseDejaDonnee();
    if (quoi === 'profession') return !connu.profession;
    return quoi === 'confiance' && !connu.confiance;
  }

  function reprise() {
    var choix = form.querySelector('input[name="coordonnees_reprises"]:checked');
    return choix ? choix.value : '';
  }

  var blocNaissance = form.querySelector('[data-date]');
  function estMineur() {
    if (!blocNaissance || blocNaissance.querySelector('[data-date-partie]').disabled) return false;
    var d = lireDate(blocNaissance);
    return !!d && d.age < 18 && d.age >= Number(blocNaissance.dataset.ageMinimum || 0);
  }

  // « hypothese » remplace une réponse pas encore donnée, pour estimer la longueur du
  // parcours (voir mesurer).
  function estActif(ecran, hypothese) {
    var v = (hypothese && hypothese.version) || version();
    var aJour = hypothese && 'miseAJour' in hypothese ? hypothese.miseAJour : reprise() === 'mettre-a-jour';
    if ('inactif' in ecran.dataset) return false;
    // Un écran retiré de la page (« Vérifiez et confirmez » d'un questionnaire ouvert par un lien).
    if (!form.contains(ecran)) return false;
    // Déjà réservé : il ne reste que le règlement et le récapitulatif.
    if (dejaReserve) return ['reglement', 'recapitulatif', 'verifier'].indexOf(ecran.dataset.ecran) >= 0;
    if (ecran.dataset.version && ecran.dataset.version !== v) return false;
    if (ecran.dataset.ecran === 'version' && connu.pratique) return false;
    if ('siAdresse' in ecran.dataset) return adresseADemander !== false;
    if (ecran.dataset.ecran === 'adresse' && adresseDejaDonnee()) return false;
    // Connue de gestion, elle ne se redemande pas ; « Mettre à jour » reste le moyen de la changer.
    if (ecran.dataset.ecran === 'adresse' && v === 'complet' && adresseConnueDeGestion()) return false;
    if (ecran.dataset.ecran === 'vous' && v === 'complet' && connu.naissance && connu.profession) return false;
    if (ecran.dataset.ecran === 'vous' && v === 'suivi' && (!connu.naissance || manque('profession', v))) return true;
    if ('siCoordonnees' in ecran.dataset && manque(ecran.dataset.ecran, v)) return true;
    if (ecran.dataset.ecran === 'confiance' && v === 'complet' && connu.confiance) return false;
    if ('siCoordonnees' in ecran.dataset) return v === 'complet' || (v === 'suivi' && aJour);
    if ('siMineur' in ecran.dataset) return !hypothese && estMineur();
    return true;
  }

  function actifs() {
    return ecrans.filter(function (e) { return estActif(e); });
  }

  // Une question d'une autre version, ou un écran hors de la suite, n'est ni vérifié
  // ni envoyé.
  // ——— La civilité, près du prénom et du nom (Florent, 03/12/2026) ———
  // Elle est écrite dans « Vos coordonnées », juste avant le prénom. Elle y reste quand
  // le prénom y est demandé et que les coordonnées seront envoyées (version complète, ou pas
  // encore choisie : la demander après coup ramenait au début, 25/12/2026) ;
  // sinon — le prénom et le nom viennent de la réservation, ou la version de suivi ne
  // demande les coordonnées que si elles ont changé — elle passe en tête de « À propos
  // de vous », qui ne s'affiche que lorsque les coordonnées sont demandées. Le champ est
  // le même : son nom, et donc ce qui part, ne changent pas.
  var blocCivilite = form.querySelector('[data-civilite]');
  var carteIdentite = blocCivilite && blocCivilite.parentNode;
  var blocPrenom = carteIdentite && carteIdentite.querySelector('[data-identite="prenom"]');
  var ecranVous = ecranNomme('vous')[0];
  var carteVous = ecranVous && ecranVous.querySelector('.res-panneau');
  function placerLaCivilite() {
    if (blocCivilite && civiliteConnue) {
      blocCivilite.hidden = true;
      tous('input', blocCivilite).forEach(function (r) { r.checked = r.value === reservation.civilite; });
    }
    // Le lien d'un e-mail : la fiche connaît la personne, la civilité ne se redemande pas.
    if (blocCivilite && connu.identite) blocCivilite.hidden = true;
    if (!blocCivilite || !carteVous) return;
    var ecranIdentite = carteIdentite.closest('[data-ecran]');
    // Un stage envoie toujours ses coordonnées avec l'inscription : la civilité reste près
    // du prénom, que le questionnaire soit demandé ou non (Florent, 20/12/2026).
    var aCote = blocPrenom && !blocPrenom.hidden && !('inactif' in ecranIdentite.dataset) && (version() !== 'suivi' || contexte === 'groupe');
    if (aCote) {
      if (blocCivilite.nextElementSibling !== blocPrenom) carteIdentite.insertBefore(blocCivilite, blocPrenom);
      tous('input', blocCivilite).forEach(function (r) { r.disabled = false; });
    } else if (carteVous.firstElementChild !== blocCivilite) {
      carteVous.insertBefore(blocCivilite, carteVous.firstElementChild);
    }
  }

  // L'écran « À propos de vous » : ce qui manque à Gestion, et le reste seulement si la
  // personne met ses informations à jour.
  function reglerAProposDeVous() {
    var garde = version() === 'suivi' && !miseAJour();
    var sansProfession = manque('profession');
    var profession = ecranVous.querySelector('[data-profession]');
    profession.hidden = garde ? !sansProfession : version() === 'complet' && !!connu.profession;
    if (profession.hidden) tous('input', profession).forEach(function (champ) { champ.disabled = true; });
    if (blocCivilite && !civiliteConnue && !connu.identite) {
      blocCivilite.hidden = garde && ecranVous.contains(blocCivilite);
      if (blocCivilite.hidden) tous('input', blocCivilite).forEach(function (champ) { champ.disabled = true; });
    }
    ecranVous.querySelector('[data-naissance-connue]').hidden = !miseAJour() || naissanceInconnue() || sansProfession;
    ecranVous.querySelector('[data-naissance-inconnue]').hidden = !naissanceInconnue();
    ecranVous.querySelector('[data-aussi-profession]').hidden = !sansProfession;
    ecranVous.querySelector('[data-profession-gardee]').hidden = !miseAJour() || sansProfession;
    ecranVous.querySelector('[data-profession-inconnue]').hidden = !sansProfession || naissanceInconnue();
  }

  // ——— Une question sans objet pour cette personne ne se pose pas (Florent, 27/12/2026) ———
  // La grossesse, à qui a choisi « M. » : « Mme », « Autre » ou une civilité inconnue la
  // gardent. Un premier breathwork, à qui Gestion sait en avoir déjà fait un avec Florent.
  // Masquée, elle n'est ni vérifiée ni envoyée : Gestion ne reçoit pas de « non » inventé.
  function sansObjet(raison) {
    if (raison === 'pratique') return connu.pratique === true;
    if (raison !== 'monsieur') return false;
    var choix = form.querySelector('input[name="coordonnees_participant[genre]"]:checked');
    return choix ? choix.value === 'M.' : connu.monsieur === true;
  }

  function appliquerVersion() {
    var suivi = form.querySelector('input[type="radio"][name="version"][value="suivi"]');
    if (suivi && connu.pratique) suivi.checked = true;
    placerLaCivilite();
    var v = version();
    tous('[data-version]').forEach(function (el) {
      var visible = el.dataset.version === v;
      if (!el.hasAttribute('data-ecran')) el.hidden = !visible;
      tous('input, select, textarea', el).forEach(function (champ) { champ.disabled = !visible; });
    });
    tous('[data-sans-objet]').forEach(function (el) {
      var inutile = sansObjet(el.dataset.sansObjet);
      var visible = (!el.dataset.version || el.dataset.version === v) && !inutile;
      el.hidden = !visible;
      // Sa réponse s'efface : si la question revient, elle se repose vide.
      tous('input', el).forEach(function (champ) { champ.disabled = !visible; if (inutile) champ.checked = false; });
    });
    tous('[data-si-coordonnees]').forEach(function (el) {
      var actif = estActif(el);
      tous('input, select, textarea', el).forEach(function (champ) { champ.disabled = !actif; });
    });
    if (blocNaissance) {
      // « Mettre à jour » sert à la profession ; une date de naissance ne change pas.
      blocNaissance.hidden = !!connu.naissance;
      if (connu.naissance) tous('input', blocNaissance).forEach(function (champ) { champ.disabled = true; champ.value = ''; });
    }
    tous('[data-si-mise-a-jour]').forEach(function (el) { el.hidden = !miseAJour() || manque(el.closest('[data-ecran]').dataset.ecran); });
    tous('[data-si-manque]').forEach(function (el) { el.hidden = !manque(el.closest('[data-ecran]').dataset.ecran); });
    if (ecranVous) reglerAProposDeVous();
    mesurer();
  }
  tous('input[name="version"], input[name="coordonnees_reprises"], input[name="coordonnees_participant[genre]"]').forEach(function (radio) {
    radio.addEventListener('change', appliquerVersion);
  });

  // ——— L'avancement : le segment de l'étape en cours, dans la barre du parcours ———
  // Tant qu'une réponse qui change la suite n'est pas donnée, on compte le parcours le
  // plus long : la barre peut sauter en avant, elle ne recule pas.
  function longueurPrevue() {
    var hypotheses = [];
    if (!version()) hypotheses = [{ version: 'complet' }, { version: 'suivi', miseAJour: true }];
    else if (version() === 'suivi' && !reprise()) hypotheses = [{ version: 'suivi', miseAJour: true }];
    var longueur = actifs().length;
    hypotheses.forEach(function (h) {
      longueur = Math.max(longueur, ecrans.filter(function (e) { return estActif(e, h); }).length);
    });
    return longueur;
  }

  // Un stage avec questionnaire de santé (19/12/2026) : la barre a deux étapes sur cette
  // page, « Inscription » (le stage, les coordonnées) puis « Questionnaire » (la santé).
  var ECRANS_INSCRIPTION = ['journee', 'identite'];
  function mesurerUnStage(position, longueur) {
    var ol = document.querySelector('.res-parcours');
    var etapes = ol && ol.dataset.libelles ? ol.dataset.libelles.split('|') : [];
    if (contexte !== 'groupe' || !window.Parcours || etapes.indexOf('Questionnaire') < 0) return false;
    var premiers = actifs().filter(function (e) { return ECRANS_INSCRIPTION.indexOf(e.dataset.ecran) >= 0; }).length;
    var auDebut = ECRANS_INSCRIPTION.indexOf(courant.dataset.ecran) >= 0;
    var part = auDebut ? (position + 1) / (premiers + 1) : (position - premiers + 1) / (longueur - premiers + 1);
    window.Parcours.rendre(etapes, etapes.indexOf(auDebut ? 'Inscription' : 'Questionnaire'), Math.round(part * 100) + '%');
    return true;
  }

  function mesurer() {
    if (!courant) return;
    var position = actifs().indexOf(courant);
    var longueur = longueurPrevue();
    if (annonce) annonce.textContent = 'Écran ' + (position + 1) + ' sur ' + longueur;
    if (dejaReserve) return avancerAuPaiement();
    if (mesurerUnStage(position, longueur)) return;
    // Relu à chaque fois : js/parcours.js peut réécrire l'étapier (le règlement choisi).
    var avancement = document.querySelector('[data-avancement]');
    if (avancement) avancement.style.width = Math.round(((position + 1) / (longueur + 1)) * 100) + '%';
  }

  // Réservé, la carte choisie : la barre est à l'étape Paiement.
  function avancerAuPaiement() {
    var ol = document.querySelector('.res-parcours');
    var etapes = ol && ol.dataset.libelles ? ol.dataset.libelles.split('|') : [];
    if (window.Parcours && reglementChoisi() === 'carte' && etapes.indexOf('Paiement') >= 0) window.Parcours.rendre(etapes, etapes.indexOf('Paiement'), '50%');
  }

  // ——— Passer d'un écran à l'autre : il glisse dans le sens de la marche ———
  function montrer(cible, sens, sansEffet) {
    if (!cible || cible === courant) return;
    // Un changement en cours est mené à son terme avant d'en commencer un autre.
    clearTimeout(minuterie);
    var sortant = courant;
    if (sortant) fermerLePaiement();
    courant = cible;
    enTransition = true;

    function entrer() {
      ecrans.forEach(function (e) {
        if (e === cible) return;
        e.hidden = true;
        e.classList.remove('est-hors-champ');
      });
      cible.style.setProperty('--res-decalage', (sens >= 0 ? 12 : -12) + 'px');
      if (!sansEffet) cible.classList.add('est-hors-champ');
      poserLeRetour(cible);
      cible.hidden = false;
      // La page ne remonte que si le début du parcours est sorti de la vue, et jusqu'à
      // lui seulement — en douceur, sauf si l'appareil demande moins d'animations.
      var repere = cible.closest('.res-page') || cible;
      var haut = repere.getBoundingClientRect().top;
      if (haut < 0) window.scrollBy({ top: haut - 12, behavior: (sansEffet || !DUREE) ? 'auto' : 'smooth' });
      mesurer();
      enregistrer();
      mesurerEtape('Parcours — écran', { ecran: cible.dataset.ecran, rang: actifs().indexOf(cible) + 1, sens: sens >= 0 ? 'avance' : 'retour' });
      // Deux images : la première pose l'état de départ, la seconde lance la transition.
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          cible.classList.remove('est-hors-champ');
          enTransition = false;
          var titre = cible.querySelector('h1');
          if (titre && !sansEffet) titre.focus({ preventScroll: true });
        });
      });
    }

    if (sortant && !sansEffet && DUREE) {
      sortant.style.setProperty('--res-decalage', (sens >= 0 ? -12 : 12) + 'px');
      sortant.classList.add('est-hors-champ');
      minuterie = setTimeout(entrer, DUREE);
    } else {
      entrer();
    }
  }

  // Le retour de l'écran : vers l'écran effectivement vu juste avant (la suite d'écrans
  // saute ceux que les réponses écartent : version, mineur, coordonnées), ou, sur le
  // premier, vers la page d'avant quand elle est connue. Une vue à l'intérieur de l'écran
  // (les heures, sur téléphone) peut nommer son propre retour (data-sous-retour).
  function poserLeRetour(cible) {
    var bouton = cible.querySelector('[data-retour]');
    var suite = actifs();
    var precedent = suite[suite.indexOf(cible) - 1];
    var nom = cible.dataset.sousRetour || (precedent && precedent.dataset.nomRetour) || '';
    if (bouton) {
      bouton.querySelector('[data-retour-libelle]').textContent = nom;
      bouton.hidden = !nom;
    }
    if (!lienPage) return;
    // Déjà réservé, on ne revient plus à la page d'avant.
    var avecLien = !dejaReserve && !nom && !precedent && lienPage.hasAttribute('href');
    if (avecLien && lienPage.parentNode !== cible) cible.insertBefore(lienPage, bouton || cible.querySelector('h1'));
    lienPage.hidden = !avecLien;
  }
  form.addEventListener('res:retour', function () { if (courant) poserLeRetour(courant); });

  // ——— L'historique ———
  // Chaque écran entre dans l'historique : le bouton et le geste « retour » du
  // navigateur reviennent à l'écran précédent sans quitter la page. Une entrée ne dit
  // que son rang : « suivant » dans le navigateur vaut « Continuer » (l'écran quitté est
  // vérifié), « précédent » vaut « Retour ». La suite d'écrans peut changer en route
  // (version, mise à jour) : on ne se fie donc jamais au nom d'écran d'une vieille entrée.
  var rang = 0;

  // « etat » : ce que l'entrée portait déjà et qu'il faut lui laisser (la vue ouverte à
  // l'intérieur d'un écran — le jour choisi, sur téléphone).
  function laReference() { return reference ? { questionnaire: reference } : {}; }
  function noter(etat) {
    history.replaceState(Object.assign({}, etat, { ecran: courant.dataset.ecran, rang: rang }, laReference()), '');
  }

  function avancer(parLHistorique) {
    if (enTransition || enEnvoi || enVerification || !verifier(courant, true)) return;
    if (!parLHistorique && courant.dataset.ecran === 'identite' && (ecranFacturation || differe)) {
      var id = identitePourLAdresse();
      var cleId = [id.prenom, id.nom, id.email, id.telephone || ''].join('|').toLowerCase();
      if (cleId !== identiteVerifiee) return verifierLAdresse(id, cleId);
    }
    var suite = actifs();
    var suivant = suite[suite.indexOf(courant) + 1];
    if (!suivant) {
      // Le dernier écran : on envoie — jamais par le bouton « suivant » du navigateur.
      if (!parLHistorique) envoyer();
      return;
    }
    if (!parLHistorique) {
      rang += 1;
      history.pushState(Object.assign({ ecran: suivant.dataset.ecran, rang: rang }, laReference()), '');
    }
    montrer(suivant, 1);
  }

  // Gestion connaît-il l'adresse de ces coordonnées ? Sans API (maquettes, local), sans
  // réponse en 8 s ou sur un refus, l'écran s'affiche : mieux vaut la demander que s'en passer.
  function verifierLAdresse(id, cleId) {
    var bouton = courant.querySelector('.res-nav [data-suivant]');
    function conclure(reponse) {
      var aDemander = !reponse.adresse;
      clearTimeout(delai);
      enVerification = false;
      if (bouton) { bouton.disabled = false; bouton.classList.remove('is-loading'); }
      adresseADemander = aDemander;
      identiteVerifiee = cleId;
      // D'autres coordonnées : la réponse posée d'office pour les précédentes s'efface.
      if (connu.pratique && !reponse.pratique) tous('input[type="radio"][name="version"]').forEach(function (c) { c.checked = false; });
      connu = reponse;
      appliquerVersion();
      // Le saut vaut pour ces coordonnées-là : changées, on redemande.
      if (!aDemander && ecranFacturation) tous('input, select', ecranFacturation).forEach(function (c) { if (c.type !== 'hidden') c.value = c.tagName === 'SELECT' ? 'FR' : ''; });
      avancer();
    }
    var delai = null;
    if (!form.dataset.api || maquette) { identiteVerifiee = cleId; adresseADemander = true; return avancer(); }
    enVerification = true;
    if (bouton) { bouton.disabled = true; bouton.classList.add('is-loading'); }
    var fini = false;
    var une = function (reponse) { if (fini) return; fini = true; conclure(reponse); };
    delai = setTimeout(function () { une({}); }, 8000);
    var corps = { identite: id };
    if (form.elements.site_web) corps.site_web = form.elements.site_web.value;
    fetch(form.dataset.api.replace(/\/$/, '') + '/v1/adresse/connue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corps),
      credentials: 'omit',
    }).then(function (r) { return r.json(); }).then(function (r) {
      var ok = !!r && r.ok === true;
      une({
        adresse: ok && r.a_demander === false,
        pratique: ok && r.deja_pratique === true,
        profession: ok && r.profession_connue === true,
        naissance: ok && r.naissance_connue === true,
        confiance: ok && r.confiance_connue === true,
      });
    }, function () { une({}); });
  }

  function reculer() {
    var suite = actifs();
    var precedent = suite[suite.indexOf(courant) - 1];
    if (precedent) montrer(precedent, -1);
  }

  window.addEventListener('popstate', function (e) {
    if (!e.state || typeof e.state.rang !== 'number' || enEnvoi) return;
    // Une entrée de même rang est une vue à l'intérieur de l'écran : il ne change pas,
    // et la page qui a posé cette entrée s'en occupe.
    if (e.state.rang === rang) return;
    var versLAvant = e.state.rang > rang;
    rang = e.state.rang;
    if (versLAvant) avancer(true);
    else reculer();
    noter(e.state);
  });

  // La page qui porte le formulaire peut ramener à un écran nommé (res:aller) : ce qui
  // y avait été choisi n'est plus valable. Les réponses restent en place.
  form.addEventListener('res:aller', function (e) {
    var cible = ecranNomme(e.detail.ecran).filter(function (x) { return estActif(x); })[0];
    if (!cible || cible === courant || enEnvoi) return;
    montrer(cible, -1, true);
    noter();
  });

  // ——— L'envoi ———
  // Tous les écrans de la suite sont revérifiés : un retour en arrière a pu vider une
  // réponse, ou changer de version. Make refait le même contrôle de son côté.
  function premierEcranEnDefaut() {
    return actifs().filter(function (e) { return !verifier(e, false); })[0] || null;
  }

  // ——— Le mode « déjà réservé » (21 et 22/12/2026) ———
  // La réservation est faite, la carte pas encore payée : les cases s'effacent, l'écran dit
  // ce qu'il reste à faire, et le bouton ouvre le paiement.
  function entrerDejaReserve() {
    var ecran = dernierEcran();
    if (!dejaReserve || !ecran) return;
    tous('[data-deja-reserve]', ecran).forEach(function (el) { el.hidden = false; });
    tous('[data-avant-envoi], [data-rdv-garde]', ecran).forEach(function (el) { el.hidden = true; });
    if (window.LuminoseBlocage) tous('[data-rdv-garde]').forEach(function (el) { window.LuminoseBlocage.afficher(el, ''); });
    var quand = form.querySelector('[data-rdv-recap-quand]');
    if (quand && !quand.textContent.trim() && dejaReserve.quand) quand.textContent = dejaReserve.quand;
    suivreLeReglement();
    if (courant) { poserLeRetour(courant); mesurer(); }
  }
  // Le paiement par carte : la page de Stancer s'ouvre (_includes/reservation/paiement-ici.html).
  function ouvrirLePaiement() {
    if (!window.LuminosePaiement) { location.href = dejaReserve.url; return; }
    var nav = dernierEcran().querySelector('.res-nav');
    nav.hidden = true;
    window.LuminosePaiement.ouvrir(dejaReserve.url, function () { nav.hidden = false; });
  }
  function fermerLePaiement() {
    if (!dejaReserve) return;
    if (window.LuminosePaiement) window.LuminosePaiement.fermer();
    var nav = dernierEcran() && dernierEcran().querySelector('.res-nav');
    if (nav) nav.hidden = false;
  }
  // Le bouton du récapitulatif, une fois réservé : la carte ouvre le paiement ; les espèces
  // changent le règlement, et mènent à la fin.
  function changerDeReglement() {
    if (!verifier(courant, true)) return;
    var choix = reglementChoisi();
    if (!choix) return;
    if (choix === 'carte') return ouvrirLePaiement();
    var jeton = (/#paiement=([A-Za-z0-9._-]{1,512})$/.exec(dejaReserve.url) || [])[1];
    var bouton = courant.querySelector('[type="submit"]') || courant.querySelector('.res-nav [data-suivant]');
    // L'échec de l'envoi dit que rien n'est réservé : ici, c'est faux. Un message à lui.
    var echec = courant.querySelector('[data-reglement-erreur]');
    if (!echec) {
      echec = document.createElement('p');
      echec.className = 'help is-danger';
      echec.setAttribute('data-reglement-erreur', '');
      echec.setAttribute('role', 'alert');
      echec.setAttribute('tabindex', '-1');
      echec.textContent = 'Le changement n\u2019a pas abouti : votre rendez-vous reste réservé. Réessayez dans un moment, ou écrivez-moi à florent@luminose.fr.';
      echec.hidden = true;
      var nav = courant.querySelector('.res-nav');
      if (nav) nav.parentNode.insertBefore(echec, nav); else courant.appendChild(echec);
    }
    if (!jeton || !form.dataset.api) { echec.hidden = false; return; }
    enEnvoi = true;
    bouton.disabled = true;
    bouton.classList.add('is-loading');
    echec.hidden = true;
    var fin = function (ok) {
      enEnvoi = false;
      bouton.disabled = false;
      bouton.classList.remove('is-loading');
      if (!ok) { echec.hidden = false; echec.focus(); return; }
      try {
        sessionStorage.removeItem('luminose_rdv_carte');
        if (dejaReserve.attente) {
          sessionStorage.removeItem(CLE_ATTENTE);
          sessionStorage.removeItem('luminose_questionnaire:' + dejaReserve.attente);
          sessionStorage.removeItem('luminose_blocage:' + dejaReserve.attente);
        }
        sessionStorage.removeItem('luminose_blocage:' + location.pathname);
      } catch (e) { /* rien à effacer */ }
      oublier();
      envoye = true;
      mesurerEtape('Règlement changé', { reglement: choix });
      // La fin reprend la barre telle qu'elle est ici, sans l'étape Paiement.
      if (window.Parcours) window.Parcours.retenir();
      var suite = new URL(dejaReserve.fin || '/', location.origin);
      suite.searchParams.set('reglement', choix);
      marquerLaFin();
      location.href = suite.pathname + suite.search;
    };
    fetch(form.dataset.api.replace(/\/$/, '') + '/v1/paiement-seance/reglement', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jeton: jeton, paiement: choix }),
      credentials: 'omit',
    }).then(function (r) { return r.json(); }).then(function (r) {
      // La carte vient d'être débitée : pas d'espèces à prévoir. La page de paiement le dit,
      // comme après un paiement abouti (25/12/2026).
      if (r && r.ok === true && r.paiement === 'recu') {
        envoye = true;
        location.href = dejaReserve.url.replace('#', (dejaReserve.url.indexOf('?') < 0 ? '?' : '&') + 'retour=stancer#');
        return;
      }
      fin(!!(r && r.ok === true));
    }, function () { fin(false); });
  }

  var questionnaireDuStage = null;
  function envoyer() {
    if (enEnvoi) return;
    if (dejaReserve) return changerDeReglement();
    var enDefaut = premierEcranEnDefaut();
    if (enDefaut) {
      montrer(enDefaut, -1, true);
      noter();
      verifier(enDefaut, true);
      return;
    }
    // Sur la page d'un rendez-vous suivi du questionnaire, le dernier écran n'a qu'un
    // bouton « Continuer vers le questionnaire » : c'est lui qui part.
    var bouton = courant.querySelector('[type="submit"]') || courant.querySelector('.res-nav [data-suivant]');
    var lent = courant.querySelector('[data-envoi-lent]');
    var echec = courant.querySelector('[data-envoi-erreur]');
    enEnvoi = true;
    bouton.disabled = true;
    bouton.classList.add('is-loading');
    if (echec) echec.hidden = true;

    // Avec l'origine de l'API (data-api, posée par la configuration de recette), le
    // questionnaire part vers la porte publique de gestion ; sans elle — et toujours
    // pour la prise de rendez-vous, que gestion ne reçoit pas encore —, l'envoi reste
    // simulé : ?simuler=lent, ?simuler=echec et ?simuler=pris montrent les états à
    // prévoir. Mêmes seuils dans les deux cas : message d'attente après 8 s, échec
    // déclaré après 30 s.
    var mode = adresse.get('simuler');
    var reel = !!form.dataset.api;
    var attente = setTimeout(function () { if (lent) lent.hidden = false; }, mode === 'lent' ? 1500 : 8000);

    function issue(resultat) {
      clearTimeout(attente);
      if (lent) lent.hidden = true;
      if (resultat === 'echec') {
        enEnvoi = false;
        bouton.disabled = false;
        bouton.classList.remove('is-loading');
        bouton.textContent = 'Réessayer';
        if (echec) { echec.hidden = false; echec.focus(); }
        return;
      }
      // Un refus (le créneau vient d'être pris) n'est pas une panne : la page qui porte
      // le formulaire dit pourquoi (res:refus) et retire ce qui n'est plus valable ; on
      // revient alors au premier écran qui n'est plus en règle, réponses conservées.
      if (resultat === 'pris') {
        enEnvoi = false;
        bouton.disabled = false;
        bouton.classList.remove('is-loading');
        form.dispatchEvent(new CustomEvent('res:refus', { detail: { motif: 'creneau_pris' } }));
        var aReprendre = premierEcranEnDefaut();
        if (aReprendre) {
          montrer(aReprendre, -1, true);
          noter();
          verifier(aReprendre, true);
        }
        return;
      }
      // La page peut compléter l'adresse de la suite (res:envoye) avant qu'on n'y parte.
      // `cle` : la clé de l'envoi, que l'inscription à une journée renvoie à gestion pour
      // lui rattacher ce questionnaire — elle ne dit rien de la personne.
      var depart = { suite: form.dataset.suite, cle: reel && contexte !== 'groupe' ? envoiId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) : null, questionnaire: questionnaireDuStage };
      // Le nom de l'écran quitté : la page suivante le donne à son retour, quand rien n'est
      // encore parti (le questionnaire qui suit le rendez-vous, le paiement d'un stage).
      depart.nomRetour = courant.dataset.nomRetour || null;
      // L'adresse de facturation d'un stage : elle part avec l'inscription, de la page du paiement.
      if (contexte === 'groupe') depart.adresse = adresseDeFacturation();
      // Revenu d'un créneau pris : le même repère qu'au premier passage, pour que le
      // questionnaire retrouve ses réponses.
      var precedente = null;
      if (differe) {
        try { precedente = JSON.parse(sessionStorage.getItem(CLE_ATTENTE) || 'null'); } catch (e) { precedente = null; }
        depart.repere = precedente && precedente.retour === location.pathname && precedente.repere ? precedente.repere : nouvelIdentifiant();
      }
      // La date du rendez-vous suit jusqu'à la fin du parcours, qui la montre dans sa
      // carte (06/12/2026) : une date, rien de personnel.
      var debutReserve = adresse.get('event_start_time');
      if (debutReserve && (contexte === 'seance' || contexte === 'decouverte') && depart.suite) {
        var versLaFin = new URL(depart.suite, location.origin);
        versLaFin.searchParams.set('event_start_time', debutReserve);
        if (enAttente) versLaFin.searchParams.set('reserve', 'oui');
        // Le règlement choisi : la page de fin dit la suite qui lui correspond.
        var regleFin = reglementChoisi();
        if (regleFin && (rendezVous || enAttente)) versLaFin.searchParams.set('reglement', regleFin);
        depart.suite = versLaFin.pathname + versLaFin.search + versLaFin.hash;
      }
      // L'étapier suit sur la page suivante : même titre, mêmes étapes (js/parcours.js).
      if (window.Parcours) window.Parcours.retenir();
      form.dispatchEvent(new CustomEvent('res:envoye', { detail: depart }));
      // Par carte (16/12/2026) : le paiement de la séance, que gestion vient de rendre, plutôt
      // que la page de fin. Il s'ouvre depuis ce même écran (22/12/2026) ; une carte qui
      // n'aboutit pas ne défait rien.
      var parCarte = false;
      if (form.dataset.urlPaiement) {
        try {
          var quandRecap = form.querySelector('[data-rdv-recap-quand]');
          var ligneQuand = enAttente && enAttente.recapitulatif && (enAttente.recapitulatif.lignes || [])[0];
          sessionStorage.setItem('luminose_rdv_carte', JSON.stringify({
            expire: Date.now() + 2 * 3600000,
            quand: (quandRecap && quandRecap.textContent.trim()) || (ligneQuand && ligneQuand.valeur) || '',
            // Pour y revenir (21/12/2026) : cette page, la page
            // du rendez-vous qui la précédait, le paiement, et la fin d'un autre règlement.
            page: location.pathname,
            attente: enAttente ? enAttente.retour : null,
            url: form.dataset.urlPaiement,
            fin: depart.suite,
          }));
          dejaReserve = JSON.parse(sessionStorage.getItem('luminose_rdv_carte'));
          parCarte = !!dejaReserve;
        } catch (e) { /* sans stockage, la page de paiement s'ouvre à part */ }
        depart.suite = form.dataset.urlPaiement;
      }
      if (differe && reel) {
        // Rien n'est encore réservé : la réservation attend le questionnaire, dans l'onglet.
        // Le brouillon de cette page reste, pour y revenir (retour, créneau pris).
        var versLaSuite = new URL(depart.suite, location.origin);
        try {
          sessionStorage.setItem(CLE_ATTENTE, JSON.stringify({
            page: versLaSuite.pathname,
            retour: location.pathname,
            repere: depart.repere || null,
            reservation: laReservation(),
            connu: connu,
            recapitulatif: leRecapitulatif(),
            jusqua: form.dataset.jusqua || null,
            nomRetour: depart.nomRetour,
          }));
        } catch (e) { /* sans stockage, la page du questionnaire renvoie au rendez-vous */ }
        clearTimeout(enregistrementPrevu);
        enregistrer();
        location.href = depart.suite;
        return;
      }
      // L'inscription à un stage : rien n'est parti non plus (elle part de la page du
      // paiement). Le brouillon reste, pour y revenir par le retour ; la page du paiement
      // l'efface quand l'inscription est enregistrée (js/paiement.js).
      if (contexte === 'groupe' && reel) {
        clearTimeout(enregistrementPrevu);
        enregistrer();
        location.href = depart.suite;
        return;
      }
      clearTimeout(enregistrementPrevu);
      // Par carte, la page reste telle qu'on la quitte, pour son retour (21/12/2026).
      if (parCarte) enregistrer();
      envoye = true;
      if (!parCarte) oublier();
      if (enAttente && !parCarte) {
        // Réservé : la réservation en attente et le brouillon du rendez-vous ont fait leur temps.
        try {
          sessionStorage.removeItem(CLE_ATTENTE);
          sessionStorage.removeItem('luminose_questionnaire:' + enAttente.retour);
          sessionStorage.removeItem('luminose_blocage:' + enAttente.retour);
        } catch (e) { /* rien à effacer */ }
      }
      // Un vrai rendez-vous pris : le signal pour Tag Manager (un premier échange seulement),
      // puis la suite — au plus une seconde plus tard, qu'il ait répondu ou non
      // (App.signalerReservation).
      var partir = function () { marquerLaFin(); location.href = depart.suite; };
      // Par carte, le récapitulatif passe au règlement, et la page de Stancer s'ouvre.
      if (parCarte) {
        enEnvoi = false;
        bouton.disabled = false;
        bouton.classList.remove('is-loading');
        entrerDejaReserve();
        partir = ouvrirLePaiement;
      }
      var typeReserve = rendezVous ? form.dataset.type : enAttente ? enAttente.reservation.type : '';
      if (typeReserve && reel && !maquette && window.App && typeof window.App.signalerReservation === 'function') {
        window.App.signalerReservation(typeReserve, numeroCommande, partir);
      } else {
        partir();
      }
    }

    // L'inscription à un stage : rien ne part ici non plus. Le questionnaire, s'il y en a
    // un, attend dans l'onglet et part joint à l'inscription, de la page du paiement
    // (_includes/reservation/inscription-suite.html, js/paiement.js).
    if (contexte === 'groupe' && reel) {
      questionnaireDuStage = null;
      if (valeur('version') !== 'aucune') {
        questionnaireDuStage = versLeContrat();
        delete questionnaireDuStage.reference;
        delete questionnaireDuStage.evenement;
        delete questionnaireDuStage.site_web;
        delete questionnaireDuStage.identite;
      }
      return issue('ok');
    }

    // Le rendez-vous suivi du questionnaire : rien ne part ici (voir CLE_ATTENTE).
    if (differe && reel) {
      mesurerEtape('Rendez-vous — vers le questionnaire');
      return issue('ok');
    }

    if (!reel) {
      setTimeout(function () { issue(mode === 'echec' ? 'echec' : mode === 'pris' ? 'pris' : 'ok'); },
        mode === 'lent' ? 5000 : mode === 'echec' ? 1200 : 400);
      return;
    }

    // Le vrai envoi. Le même envoiId sert de clé : une relance après un échec rend le
    // même reçu, sans second questionnaire (règle 5 de gestion). Un refus « invalide »
    // est une panne pour la personne : la page a déjà tout vérifié, c'est un écart de
    // contrat à corriger, pas une saisie à reprendre.
    var abandon = new AbortController();
    var delai = setTimeout(function () { abandon.abort(); }, 30000);
    var avecLaReservation = rendezVous || !!enAttente;
    fetch(form.dataset.api.replace(/\/$/, '') + (avecLaReservation ? '/v1/reservation' : '/v1/questionnaires'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rendezVous ? laReservation() : enAttente ? laReservationJointe() : versLeContrat()),
      signal: abandon.signal,
      credentials: 'omit',
    }).then(function (r) {
      return r.status === 200 ? r.json() : null;
    }).then(function (reponse) {
      clearTimeout(delai);
      mesurerLaReponse(reponse);
      if (reponse && reponse.ok === true && avecLaReservation) {
        form.dataset.reference = reponse.reference;
        // Le numéro de commande d'un premier échange (gestion le rend pour rencontre et
        // rencontre_breathwork) : pour la balise de secours seulement, jamais gardé.
        numeroCommande = typeof reponse.numeroDeCommande === 'string' ? reponse.numeroDeCommande : null;
        // Par carte : la page de paiement de la séance, sur le site (gestion, contrat §3.1).
        var url = reponse.paiement && reponse.paiement.mode === 'carte' ? String(reponse.paiement.url_paiement || '') : '';
        try { if (url && new URL(url).origin === location.origin) form.dataset.urlPaiement = url; } catch (e) { /* une adresse illisible : la page de fin, et l'e-mail donne le lien */ }
      }
      // Le créneau n'est plus disponible (pris entre-temps, ou sorti de la fenêtre) : un refus,
      // pas une panne — la page le dit et fait choisir une autre heure.
      if (reponse && reponse.ok === false && (reponse.motif === 'creneau_pris' || reponse.motif === 'hors_fenetre')) {
        if (enAttente) return revenirAuCreneau();
        envoiId = nouvelIdentifiant();
        return issue('pris');
      }
      issue(reponse && reponse.ok === true ? 'ok' : 'echec');
    }).catch(function () {
      clearTimeout(delai);
      mesurerLaReponse(null);
      issue('echec');
    });
  }

  // Le créneau a été pris pendant le questionnaire (sa garde avait expiré) : retour au
  // choix du créneau, coordonnées et réponses gardées dans l'onglet ; le questionnaire
  // les retrouvera au retour.
  function revenirAuCreneau() {
    enregistrer();
    try { sessionStorage.setItem('luminose_reprendre_rdv', enAttente.retour); } catch (e) { /* le rendez-vous repart de zéro */ }
    location.href = enAttente.retour;
  }

  // Ce que la page qui porte le formulaire veut mesurer (le créneau gardé, sa garde échue).
  form.addEventListener('res:mesure', function (e) {
    if (e.detail && e.detail.nom) mesurerEtape(e.detail.nom, e.detail.proprietes || {});
  });

  // La réponse de l'API, mesurée : une réussite, un refus et son motif, ou une panne
  // (« indisponible » : pas de réponse, une erreur du serveur, un refus hors de la liste).
  function mesurerLaReponse(reponse) {
    var reussi = !!reponse && reponse.ok === true;
    if (enAttente) {
      // Le rendez-vous et son questionnaire, partis ensemble : les deux étapes à la fois.
      if (reussi) {
        mesurerEtape('Questionnaire envoyé');
        var modeJoint = enAttente.reservation.mode || MODES[enAttente.reservation.type] || '';
        var proprietesJointes = modeJoint ? { mode: modeJoint } : {};
        var regleJoint = reglementChoisi();
        if (regleJoint) proprietesJointes.reglement = regleJoint;
        mesurerEtape('Rendez-vous réservé', proprietesJointes);
        return;
      }
      var motifJoint = reponse && ['creneau_pris', 'hors_fenetre', 'invalide'].indexOf(reponse.motif) >= 0 ? reponse.motif : 'indisponible';
      mesurerEtape('Réservation refusée', { motif: motifJoint });
      return;
    }
    if (!rendezVous) {
      mesurerEtape(reussi ? 'Questionnaire envoyé' : 'Questionnaire — envoi en échec');
      return;
    }
    if (reussi) {
      var choisi = form.querySelector('input[name="mode"]:checked');
      var mode = choisi ? choisi.value : (MODES[form.dataset.type] || '');
      var proprietes = mode ? { mode: mode } : {};
      var regle = reglementChoisi();
      if (regle) proprietes.reglement = regle;
      mesurerEtape('Rendez-vous réservé', proprietes);
      return;
    }
    var motif = reponse && ['creneau_pris', 'hors_fenetre', 'invalide'].indexOf(reponse.motif) >= 0 ? reponse.motif : 'indisponible';
    mesurerEtape('Réservation refusée', { motif: motif });
  }

  // Le créneau choisi, et dans combien de jours il tombe. Seul un choix de la personne
  // compte : pas l'heure que la page recoche d'elle-même après un rechargement.
  if (rendezVous) {
    form.addEventListener('change', function (e) {
      if (e.target.name !== 'debut' || !e.isTrusted || !e.target.checked) return;
      var jour = String(e.target.value).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) return;
      mesurerEtape('Créneau choisi', { delai_jours: joursEntre(jourDeParis(new Date()), jour) });
    });
  }

  // ——— Le contrat de gestion (packages/contrat, questionnaire) ———
  // Les noms des champs restent ceux des scénarios Make ; ce qui part vers gestion est
  // composé ici, à l'envoi. Une valeur vide part comme null, jamais comme "".
  var VERSION_FORMULAIRE = 'site-2026-11';
  var CONTEXTES = { seance: 'seance', decouverte: 'decouverte', groupe: 'groupe', journee: 'journee_externe' };

  function valeur(nom) {
    var champ = form.elements[nom];
    if (!champ) return null;
    var v = champ.value !== undefined ? champ.value : '';
    v = String(v || '').trim();
    return v === '' ? null : v;
  }
  function civilite(v) { return v === 'Mme' || v === 'M.' ? v : null; }
  // Le champ caché garde la date comme Make la lit (jj/mm/aaaa) ; gestion la veut en aaaa-mm-jj.
  function dateIso(v) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v || '');
    return m ? m[3] + '-' + m[2] + '-' + m[1] : null;
  }

  // La réservation (contrat §3.1) : le type, le début choisi, l'identité, et ce que le type
  // demande en plus. Les questions partent avec leur libellé, dans l'ordre de la page.
  function laReservation() {
    var reponses = [];
    tous('[name^="reponses["]').forEach(function (champ) {
      if (champ.type === 'radio' && !champ.checked) return;
      if (champ.closest('[data-ecran]') && !estActif(champ.closest('[data-ecran]'))) return;
      var texte = String(champ.value || '').trim();
      if (!texte || reponses.some(function (r) { return r.nom === champ.name; })) return;
      var groupe = champ.closest('[role="radiogroup"]');
      var etiquette = groupe ? document.getElementById(groupe.getAttribute('aria-labelledby')) : form.querySelector('label[for="' + champ.id + '"]');
      reponses.push({ nom: champ.name, question: ((etiquette && etiquette.textContent) || champ.name).trim().replace(/\s+/g, ' ').slice(0, 500), reponse: texte.slice(0, 2000) });
    });
    var choisi = form.querySelector('input[name="debut"]:checked');
    var mode = form.querySelector('input[name="mode"]:checked');
    var envoi = {
      cle: envoiId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64),
      type: form.dataset.type,
      debut: choisi ? choisi.value : '',
      identite: {
        // « Autre » ne part pas : gestion ne connaît que Mme et M.
        civilite: civilite(valeur('identite[civilite]')),
        prenom: valeur('identite[prenom]') || '',
        nom: valeur('identite[nom]') || '',
        email: valeur('identite[email]') || '',
        telephone: valeur('identite[telephone]'),
      },
      reponses: reponses.map(function (r, i) { return { rang: i + 1, question: r.question, reponse: r.reponse }; }),
    };
    // Le champ piège : vide pour une personne ; rempli, l'API refuse l'envoi.
    if (form.elements.site_web) envoi.site_web = form.elements.site_web.value;
    if (mode) envoi.mode = mode.value;
    // Le clic d'annonce, avec l'accord du visiteur seulement (js/luminose.js).
    var provenance = window.App && typeof window.App.provenanceReservation === 'function' ? window.App.provenanceReservation() : null;
    if (provenance) envoi.provenance = provenance;
    if (form.elements.conditions && form.elements.conditions.checked) envoi.conditions = { acceptees: true, version: 1 };
    if (form.elements.liste_attente) envoi.liste_attente = !!form.elements.liste_attente.checked;
    // Le règlement choisi d'une séance payante : carte ou espèces (16/12/2026 ; plus de virement sur le site, 22/12/2026).
    var reglement = reglementChoisi();
    if (reglement) envoi.paiement = reglement;
    // L'adresse de facturation, saisie sur son écran (21/12/2026).
    var adresseSaisie = adresseDeFacturation();
    if (adresseSaisie) envoi.adresse = adresseSaisie;
    // Le créneau gardé (js/reservation-rdv.js) : gestion le rend à l'envoi.
    if (/^[A-Za-z0-9_-]{16,64}$/.test(form.dataset.blocage || '')) envoi.blocage = form.dataset.blocage;
    return envoi;
  }

  // La réservation laissée par la page du rendez-vous, et ce questionnaire joint : un seul
  // envoi. Le questionnaire joint ne porte ni référence, ni évènement, ni champ piège
  // (packages/contrat, questionnaireJoint) ; l'identité est celle de la réservation.
  function laReservationJointe() {
    var envoi = JSON.parse(JSON.stringify(enAttente.reservation));
    var q = versLeContrat();
    delete q.reference;
    delete q.evenement;
    delete q.site_web;
    delete q.identite;
    envoi.questionnaire = q;
    // Les cases sont cochées ici, à la vérification.
    delete envoi.conditions;
    delete envoi.liste_attente;
    delete envoi.paiement;
    if (form.elements.conditions && form.elements.conditions.checked) envoi.conditions = { acceptees: true, version: 1 };
    if (form.elements.liste_attente) envoi.liste_attente = !!form.elements.liste_attente.checked;
    var reglement = reglementChoisi();
    if (reglement) envoi.paiement = reglement;
    return envoi;
  }

  function versLeContrat() {
    var version = valeur('version');
    var reponses = [];
    var vues = {};
    tous('input[name^="sante["], input[name^="sante_suite["], textarea[name^="sante"]').forEach(function (champ) {
      var nom = champ.name;
      // Une question de l'autre version, ou sans objet : sa réponse, donnée avant un retour
      // en arrière, ne part pas.
      if (champ.disabled || vues[nom]) return;
      if (champ.closest('[data-ecran]') && !estActif(champ.closest('[data-ecran]'))) return;
      var ligne = champ.closest('.res-ligne, .field');
      var question = ligne && ligne.querySelector('.res-ligne-question, label');
      var choisi = champ.type === 'radio' ? form.querySelector('input[name="' + nom + '"]:checked') : champ;
      var texte = choisi ? String(choisi.value || '').trim() : '';
      vues[nom] = true;
      if (!texte) return;
      reponses.push({
        cle: nom.replace(/\]$/, '').replace('[', '.').toLowerCase().replace(/[^a-z0-9._-]/g, '-').slice(0, 80),
        libelle: ((question && question.textContent) || nom).trim().replace(/\s+/g, ' ').slice(0, 500),
        reponse: texte.slice(0, 2000),
      });
    });

    var envoi = {
      cle: envoiId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64),
      contexte: CONTEXTES[contexte] || 'seance',
      version: version === 'suivi' ? 'suivi' : 'complet',
      version_formulaire: VERSION_FORMULAIRE,
      identite: {
        prenom: valeur('coordonnees_participant[prenom]') || '',
        nom: valeur('coordonnees_participant[nom]') || '',
        email: valeur('coordonnees_participant[email]') || '',
        telephone: valeur('coordonnees_participant[telephone]'),
      },
      reponses: reponses,
      declaration: true,
      accord: { accepte: true, version: 1 },
    };
    if (connu.identite) delete envoi.identite;
    var facture = adresseDeFacturation() || (enAttente && enAttente.reservation ? enAttente.reservation.adresse : null);
    var entier = version !== 'suivi' || reprise() === 'mettre-a-jour';
    if (entier) {
      envoi.coordonnees = {
        civilite: civilite(valeur('coordonnees_participant[genre]')),
        date_naissance: dateIso(valeur('coordonnees_participant[date-naissance]')),
        profession: valeur('coordonnees_participant[profession]'),
        // Déjà donnée pour la facture : l'écran d'adresse du questionnaire ne s'est pas affiché.
        adresse: valeur('coordonnees_participant[adresse]') || (facture && facture.adresse) || null,
        code_postal: valeur('coordonnees_participant[code_postal]') || (facture && facture.code_postal) || null,
        ville: valeur('coordonnees_participant[ville]') || (facture && facture.ville) || null,
      };
    } else {
      // « Rien n'a changé » : seulement ce qui manquait à Gestion, et qui vient d'être demandé.
      var manquants = {};
      if (naissanceInconnue()) manquants.date_naissance = dateIso(valeur('coordonnees_participant[date-naissance]'));
      if (manque('profession')) manquants.profession = valeur('coordonnees_participant[profession]');
      if (manque('adresse')) ['adresse', 'code_postal', 'ville'].forEach(function (c) { manquants[c] = valeur('coordonnees_participant[' + c + ']'); });
      if (Object.keys(manquants).length) envoi.coordonnees = manquants;
    }
    if (entier || manque('confiance')) {
      envoi.confiance = {
        civilite: civilite(valeur('coordonnees_secours[genre]')),
        prenom: valeur('coordonnees_secours[prenom]'),
        nom: valeur('coordonnees_secours[nom]'),
        telephone: valeur('coordonnees_secours[telephone]'),
        email: valeur('coordonnees_secours[email]'),
      };
    }
    var informations = valeur('informations-complementaires');
    if (informations) envoi.informations = informations;
    // Le champ piège : vide pour une personne ; rempli, l'API refuse l'envoi.
    if (form.elements.site_web) envoi.site_web = form.elements.site_web.value;
    // Le lien d'un questionnaire porte sa référence après le # (gestion, §14.5) ; sinon,
    // pour une journée, l'évènement choisi (une inscription, ou chez l'organisateur).
    if (reference) envoi.reference = reference;
    else if ((contexte === 'journee' || contexte === 'groupe') && valeur('notion_page_id')) envoi.evenement = valeur('notion_page_id').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
    return envoi;
  }

  // La réservation par carte laissée pour le retour (voir dejaReserve), relue au retour.
  function parCarteLaissee() {
    try {
      var faite = JSON.parse(sessionStorage.getItem('luminose_rdv_carte') || 'null');
      if (faite && faite.page === location.pathname && faite.url && faite.expire > Date.now()) { dejaReserve = faite; return true; }
    } catch (e) { /* rien de gardé */ }
    return false;
  }

  // Revenir sur le questionnaire après l'envoi ne doit pas rendre les réponses lisibles
  // (le navigateur peut ressortir la page telle qu'il l'a quittée).
  var aRepondu = false;
  function noterUneReponse(e) { if (e.isTrusted) aRepondu = true; }
  form.addEventListener('input', noterUneReponse);
  form.addEventListener('change', noterUneReponse);

  window.addEventListener('pageshow', function (e) {
    if (e.persisted && parCarteLaissee()) {
      // Revenu de la page de Stancer : la page est telle qu'on l'a quittée.
      enEnvoi = false;
      fermerLePaiement();
      tous('.res-nav .is-loading').forEach(function (b) { b.classList.remove('is-loading'); b.disabled = false; });
      entrerDejaReserve();
      return;
    }
    if (e.persisted) {
      // Revenu d'une page suivante qui n'a rien envoyé (le questionnaire après le
      // rendez-vous, le paiement d'un stage) : la page est telle qu'on l'a quittée, son
      // bouton encore « en cours ». Si la page suivante a envoyé entre-temps, elle a
      // effacé le brouillon : on ne revient pas avant ce geste, on repart de zéro.
      if (!envoye && !(enEnvoi && !lire())) {
        if (enEnvoi) {
          enEnvoi = false;
          tous('.res-nav .is-loading').forEach(function (b) { b.classList.remove('is-loading'); b.disabled = false; });
        }
        return;
      }
      form.reset();
      oublier();
      location.reload();
      return;
    }
    // Page rouverte par l'historique : le navigateur remet de lui-même les anciennes
    // valeurs dans les champs, après les scripts. Sans brouillon — donc après un envoi,
    // ou pour une autre réservation — elles n'ont rien à faire là.
    if (!brouillon && !aRepondu) {
      form.reset();
      poserLaReservation();
      appliquerVersion();
    }
  });
  window.addEventListener('pagehide', function () {
    clearTimeout(enregistrementPrevu);
    // Sans formulaire montré (« Ouvrez ce questionnaire par votre lien »), rien à garder :
    // un brouillon vide faisait dire à la page rechargée « Votre séance est réservée ».
    if (form.hidden) return;
    enregistrer();
  });

  form.addEventListener('click', function (e) {
    // Un bouton qui déplie un texte (le texte complet de l'avertissement) et le replie.
    var deplier = e.target.closest('[data-deplier]');
    if (deplier) {
      var texte = document.getElementById(deplier.dataset.deplier);
      var ouvert = texte.hidden;
      texte.hidden = !ouvert;
      deplier.setAttribute('aria-expanded', ouvert ? 'true' : 'false');
      if (!deplier.dataset.libelleFerme) deplier.dataset.libelleFerme = deplier.textContent;
      deplier.textContent = ouvert ? deplier.dataset.libelleOuvert : deplier.dataset.libelleFerme;
      return;
    }
    if (e.target.closest('[data-suivant]')) avancer();
    if (e.target.closest('[data-retour]') && !enTransition) {
      // Une vue de l'écran (les heures du jour, sur téléphone) : la page qui la tient y revient.
      if (courant && courant.dataset.sousRetour) return form.dispatchEvent(new CustomEvent('res:sous-retour'));
      // Le même chemin que le retour du navigateur. Sans entrée d'historique derrière soi
      // (brouillon repris au milieu du parcours), le retour reste dans la page au lieu de la quitter.
      if (rang > 0) history.back();
      else { reculer(); noter(history.state); }
    }
  });

  // Entrée (ci-dessous), ou le bouton d'envoi du dernier écran.
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    avancer();
  });

  // ——— La touche Entrée vaut le bouton de l'écran (Florent, 26/12/2026) ———
  // Le navigateur ne la prend en compte que dans un champ qui a le focus. Or un écran qui
  // s'ouvre met le focus sur son h1, et Safari ne le donne pas au choix qu'on vient de
  // cocher : Entrée n'y faisait rien. Un bouton, un lien, une liste ou une zone de texte
  // gardent leur propre Entrée. Au dernier écran, qui envoie, Entrée hors d'un champ ne vaut
  // que si l'on y a répondu à quelque chose : une frappe de trop n'envoie rien.
  var ecranTouche = null;
  form.addEventListener('change', function () { ecranTouche = courant; });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (!courant || !courant.offsetParent || document.querySelector('.modal.is-active')) return;
    var dansUnChamp = courant.contains(e.target) && e.target.matches('input');
    if (!dansUnChamp) {
      if (e.target !== document.body && !(courant.contains(e.target) && e.target.matches('h1'))) return;
      if (courant.dataset.ecran === 'creneau' && !courant.querySelector('input[name="debut"]:checked')) return;
      if (courant.querySelector('[type="submit"]') && ecranTouche !== courant) return;
    }
    // La page de Stancer s'ouvre : le bouton n'y est plus, Entrée non plus.
    var nav = courant.querySelector('.res-nav');
    if (nav && nav.hidden) return;
    e.preventDefault();
    if (!e.repeat) form.dispatchEvent(new Event('submit', { cancelable: true }));
  });

  // ——— L'état du lien, avant de rien montrer ———
  // Ouvert par un lien de gestion (#r=…), le questionnaire demande d'abord si ce lien vaut
  // encore (_includes/reservation/lien-questionnaire.html) : la référence seule, dans le
  // corps. Rend 'valable', 'deja_rempli', 'revoque', 'expire', 'lien_invalide', ou null
  // quand on ne sait pas (panne, refus 'ferme', 'trop_de_demandes', 'invalide', délai) :
  // le questionnaire s'affiche alors, comme avant. Juste après une réservation sur le
  // site, rien n'est demandé : le lien vient d'être fait.
  var zoneLien = document.querySelector('[data-lien-questionnaire]');
  function etatDuLien() {
    if (!reference || !zoneLien || zoneLien.dataset.verifier !== 'oui' || !form.dataset.api || depuisLaReservation || rendezVous) {
      return Promise.resolve(null);
    }
    var abandon = new AbortController();
    var delai = setTimeout(function () { abandon.abort(); }, 8000);
    return fetch(form.dataset.api.replace(/\/$/, '') + '/v1/questionnaires/lien/etat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference: reference }),
      signal: abandon.signal,
      credentials: 'omit',
    }).then(function (r) {
      return r.status === 200 ? r.json() : null;
    }).then(function (r) {
      clearTimeout(delai);
      if (r && r.ok === true && ['valable', 'deja_rempli', 'revoque', 'expire'].indexOf(r.etat) >= 0) {
        if (r.etat === 'valable' && r.connu) apprendreDuLien(r.connu);
        return r.etat;
      }
      if (r && r.ok === false && r.motif === 'lien_invalide') return 'lien_invalide';
      return null;
    }).catch(function () {
      clearTimeout(delai);
      return null;
    });
  }

  // La fiche de la séance que le lien désigne : ce qu'elle porte ne se redemande pas.
  // L'identité ne part pas non plus, Gestion la lit sur la fiche (voir versLeContrat).
  function apprendreDuLien(c) {
    connu = { identite: c.identite === true, adresse: c.adresse === true, pratique: c.deja_pratique === true, profession: c.profession === true, naissance: c.naissance === true, confiance: c.confiance === true, monsieur: c.monsieur === true };
    if (!connu.identite || !identite) return;
    identite.dataset.inactif = '';
    tous('[data-identite] input', identite).forEach(function (champ) { champ.disabled = true; });
  }

  function montrerEtatDuLien(etat) {
    var nom = etat === 'deja_rempli' || etat === 'sans_lien' ? etat : 'plus_valable';
    var bloc = zoneLien.querySelector('[data-lien-etat="' + nom + '"]');
    // Le brouillon d'une séance dont le lien ne vaut plus n'a plus de raison d'être.
    oublier();
    form.hidden = true;
    bloc.hidden = false;
    // Sans rendez-vous, la barre ne coche pas l'étape « Rendez-vous ».
    if (nom === 'sans_lien') Array.prototype.forEach.call(document.querySelectorAll('.res-parcours > *, .res-parcours-traits > *'), function (el) { el.style.visibility = 'hidden'; });
    var titre = bloc.querySelector('h1');
    if (titre) titre.focus({ preventScroll: true });
  }

  // ——— Départ ———
  function demarrer() {
    form.hidden = false;
    ecrans.forEach(function (ecran) { ecran.hidden = true; });
    appliquerVersion();
    var suiteDeDepart = actifs();
    if (!suiteDeDepart.length) return;
    var depart = suiteDeDepart[0];
    if (dejaReserve) {
      // Déjà réservé : « Vérifiez et confirmez », le dernier écran.
      depart = suiteDeDepart[suiteDeDepart.length - 1];
    } else if (brouillon && brouillon.ecran) {
      // Page rechargée : on reprend à l'écran quitté, sans dépasser le premier écran qui
      // ne serait plus en règle.
      var voulu = ecranNomme(brouillon.ecran).filter(function (e) { return estActif(e); })[0];
      for (var i = 0; voulu && i < suiteDeDepart.length; i += 1) {
        depart = suiteDeDepart[i];
        if (depart === voulu || !verifier(depart, false)) break;
      }
    }
    if (history.state && typeof history.state.rang === 'number') rang = history.state.rang;
    montrer(depart, 1, true);
    noter(history.state);
    entrerDejaReserve();
  }

  ecrans.forEach(function (ecran) { ecran.hidden = true; });
  if (reference && zoneLien && zoneLien.dataset.verifier === 'oui' && !depuisLaReservation && !rendezVous) {
    // Rien ne s'affiche tant que l'état n'est pas connu : un lien révoqué ne dit jamais
    // « Votre séance est réservée ».
    form.hidden = true;
    etatDuLien().then(function (etat) {
      if (etat && etat !== 'valable') montrerEtatDuLien(etat);
      else demarrer();
    });
  } else if (zoneLien && !rendezVous && !reference && !enAttente && !dejaReserve && !arriveAvecDesDonnees && !brouillon) {
    // Ouverte seule — un favori, une adresse tapée —, la page annonçait « Votre séance est
    // réservée » (essais du 25/12/2026) : ni lien, ni réservation en cours, elle dit par où passer.
    montrerEtatDuLien('sans_lien');
  } else {
    demarrer();
  }
})();
