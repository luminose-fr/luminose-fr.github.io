// Payer : une séance par le lien reçu (Stancer), une journée par carte (Stripe).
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
// S'inscrire à une journée et la payer (inscription-etape-2.html, data-paiement="inscription") :
// - l'évènement et l'identité viennent de l'étape 1, gardés dans l'onglet
//   (sessionStorage) le temps de passer d'une page à l'autre — jamais dans l'adresse ;
// - POST /v1/inscriptions : la place est gardée, la réponse porte le montant et le
//   secret du paiement ; le formulaire de carte de Stripe s'affiche dans la page ;
// - après le paiement, POST /v1/inscriptions/etat jusqu'à « recu », puis l'étape 3.
//
// Une panne (pas de réponse, ou une réponse inattendue) dit d'appeler Florent : la
// page ne devine rien.
(function () {
  'use strict';

  var racine = document.querySelector('[data-paiement]');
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
  function ecrire(selecteur, texte) {
    Array.prototype.forEach.call(racine.querySelectorAll(selecteur), function (el) { el.textContent = texte; });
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

  // ——— Payer une séance ———
  function seance() {
    var lu = /^#paiement=([A-Za-z0-9._-]{1,512})$/.exec(location.hash);
    var retour = new URLSearchParams(location.search).get('retour') === 'stancer';
    if (location.hash || retour) history.replaceState(null, '', location.pathname);
    var jeton = lu ? lu[1] : null;
    if (!jeton) { montrer(retour ? 'retour-sans-jeton' : 'sans-lien'); return; }

    function refus(reponse) {
      if (reponse && reponse.motif === 'lien_invalide') montrer('invalide');
      else montrer('panne');
    }

    function verifierLeRetour() {
      montrer('verification');
      var essais = 0;
      (function encore() {
        appeler('/v1/paiement-seance/etat', { jeton: jeton }).then(function (r) {
          if (!r || r.ok !== true) return refus(r);
          if (r.paiement === 'recu') { ecrire('[data-montant-paye]', euros(r.montant_centimes)); return montrer('recu'); }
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
          ecrire('[data-libelle]', r.libelle);
          ecrire('[data-montant]', euros(r.montant_centimes));
          if (r.paiement === 'recu') return montrer('deja-reglee');
          // La fiche n'a pas d'adresse : la facture en a besoin. Son envoi lance le paiement.
          if (r.adresse_requise) return montrer('adresse');
          if (r.paiement === 'pret' && r.url_paiement) {
            var bouton = $('[data-payer]');
            bouton.href = r.url_paiement;
            return montrer('pret');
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
    if (retour) verifierLeRetour(); else ouvrir();
  }

  // ——— S'inscrire à une journée et la payer ———
  var CLE_INSCRIPTION = 'luminose_inscription';

  function inscription() {
    var form = $('[data-inscription]');
    var bouton = $('[data-continuer]');
    var payer = $('[data-payer-carte]');
    var erreur = $('[data-erreur-carte]');
    var stripe = null;
    var elements = null;
    var reference = null;
    var cle = null;

    var garde = null;
    try { garde = JSON.parse(sessionStorage.getItem(CLE_INSCRIPTION) || 'null'); } catch (e) { garde = null; }
    var evenement = garde && garde.evenement ? String(garde.evenement).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) : null;
    if (!evenement) { montrer('sans-journee'); return; }
    // L'identité saisie à l'étape 1, à vérifier : elle n'est pas redemandée.
    ['prenom', 'nom', 'email', 'telephone'].forEach(function (champ) {
      if (garde.identite && garde.identite[champ] && form.elements[champ]) form.elements[champ].value = garde.identite[champ];
    });
    montrer('coordonnees');

    function nouvelleCle() {
      var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
      return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(32)), function (o) { return alphabet[o % 64]; }).join('');
    }

    function valide() {
      var ok = true;
      Array.prototype.forEach.call(form.querySelectorAll('[data-requis]'), function (bloc) {
        var champ = bloc.querySelector('input');
        var bon = champ.type === 'checkbox' ? champ.checked : champ.checkValidity() && champ.value.trim() !== '';
        bloc.classList.toggle('est-en-erreur', !bon);
        if (!bon && ok) { champ.focus(); ok = false; }
      });
      return ok;
    }

    function chargerStripe() {
      if (window.Stripe) return Promise.resolve();
      return new Promise(function (resoudre, rejeter) {
        var s = document.createElement('script');
        s.src = 'https://js.stripe.com/v3/';
        s.onload = resoudre;
        s.onerror = rejeter;
        document.head.appendChild(s);
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (bouton.disabled || !valide()) return;
      bouton.disabled = true;
      bouton.classList.add('is-loading');
      // Une clé par envoi : un double clic, une relance après une coupure rendent la même
      // inscription, sans seconde place (règle 5 de gestion).
      cle = cle || nouvelleCle();
      var telephone = form.elements.telephone.value.trim();
      appeler('/v1/inscriptions', {
        cle: cle,
        evenement: evenement,
        identite: {
          prenom: form.elements.prenom.value.trim(),
          nom: form.elements.nom.value.trim(),
          email: form.elements.email.value.trim(),
          telephone: telephone || null,
        },
        paiement: 'carte',
        site_web: form.elements.site_web.value,
      }).then(function (r) {
        bouton.disabled = false;
        bouton.classList.remove('is-loading');
        if (!r) { cle = null; return montrer('panne'); }
        if (r.ok !== true) {
          cle = null;
          if (r.motif === 'journee_complete') return montrer('complet');
          if (r.motif === 'invalide' && r.champs && r.champs.indexOf('evenement') >= 0) return montrer('sans-journee');
          return montrer('panne');
        }
        reference = r.inscription;
        try { sessionStorage.removeItem(CLE_INSCRIPTION); } catch (e2) { /* rien à effacer */ }
        if (r.paiement.mode === 'aucun') return location.assign(racine.dataset.suite);
        ecrire('[data-montant]', euros(r.montant_centimes));
        var jusqua = new Date(r.retenue_jusqua);
        ecrire('[data-retenue]', jusqua.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h '));
        return chargerStripe().then(function () {
          stripe = window.Stripe(racine.dataset.stripe);
          elements = stripe.elements({
            clientSecret: r.paiement.secret_stripe,
            locale: 'fr',
            appearance: { theme: 'stripe', variables: { colorPrimary: '#613F7F', fontFamily: 'inherit' } },
          });
          elements.create('payment', { fields: { billingDetails: { email: 'never', name: 'never' } } }).mount($('[data-carte]'));
          montrer('carte');
        }).catch(function () { montrer('panne'); });
      });
    });

    payer.addEventListener('click', function () {
      if (payer.disabled || !stripe) return;
      payer.disabled = true;
      payer.classList.add('is-loading');
      erreur.hidden = true;
      stripe.confirmPayment({
        elements: elements,
        redirect: 'if_required',
        confirmParams: {
          payment_method_data: { billing_details: { name: (form.elements.prenom.value + ' ' + form.elements.nom.value).trim(), email: form.elements.email.value.trim() } },
        },
      }).then(function (resultat) {
        if (resultat.error) {
          payer.disabled = false;
          payer.classList.remove('is-loading');
          erreur.textContent = resultat.error.message || 'Le paiement n’a pas abouti.';
          erreur.hidden = false;
          return;
        }
        verifierInscription();
      });
    });

    // Le paiement est envoyé : gestion le confirme (annonce de Stripe, ou sa propre lecture).
    function verifierInscription() {
      montrer('verification');
      var essais = 0;
      (function encore() {
        appeler('/v1/inscriptions/etat', { inscription: reference }).then(function (r) {
          if (r && r.ok === true && r.paiement === 'recu') return location.assign(racine.dataset.suite);
          if (r && r.ok === true && r.paiement === 'echoue') return montrer('echoue');
          if (!r || r.ok !== true) return montrer('panne');
          essais += 1;
          if (essais >= 20) return montrer('attente');
          attendre(3000).then(encore);
        });
      })();
    }
  }

  if (racine.dataset.paiement === 'seance') seance();
  else if (racine.dataset.paiement === 'inscription') inscription();
})();
