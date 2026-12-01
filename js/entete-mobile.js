// L'en-tête pour téléphone, sous 769 px (_includes/entete-telephone.html).
// Ouvrir et fermer le menu, rendre la page inerte pendant ce temps, amener la page en
// cours dans le sous-menu. Chargé une fois, par _includes/scripts.html ; sur une page
// sans navigation, il ne trouve pas l'en-tête et ne fait rien.
//
// La page inerte s'appuie sur l'attribut `inert`, sans solution de rechange :
// Safari 15.5, Chrome 102, Firefox 112 et suivants.
(function () {
  'use strict';

  var entete = document.querySelector('[data-entete-mobile]');
  if (!entete || entete.hasAttribute('data-entete-actif')) return;
  entete.setAttribute('data-entete-actif', '');

  var bouton = entete.querySelector('[data-entete-menu]');
  var menu = document.getElementById('entete-menu');
  // La même largeur que is-hidden-tablet, qui masque l'en-tête au-dessus.
  var auDessusDuSeuil = window.matchMedia('(min-width: 769px)');

  function estOuvert() {
    return bouton.getAttribute('aria-expanded') === 'true';
  }

  // Fermé, le menu n'est atteignable ni au clavier ni au lecteur d'écran, tout de suite :
  // `inert` n'attend pas la fin du fondu (la visibilité, elle, attend).
  menu.inert = true;

  function ouvrir(ouvert) {
    menu.classList.toggle('est-ouvert', ouvert);
    menu.inert = !ouvert;
    bouton.setAttribute('aria-expanded', ouvert ? 'true' : 'false');
    // Le même bouton ouvre et ferme : son libellé dit ce qu'il fera.
    bouton.textContent = ouvert ? 'Fermer' : 'Menu';
    // La page ne défile pas sous le menu.
    document.documentElement.classList.toggle('entete-menu-ouvert', ouvert);
    rendreLeResteInerte(ouvert);
    if (ouvert) menu.scrollTop = 0;
  }

  // Menu ouvert, la page qu'il recouvre ne doit plus recevoir ni le clavier ni le
  // lecteur d'écran : tout ce qui n'est pas l'en-tête devient inerte, puis le redevient.
  // Un élément déjà inerte avant l'ouverture le reste après la fermeture.
  function rendreLeResteInerte(ouvert) {
    for (var noeud = entete; noeud && noeud !== document.body; noeud = noeud.parentNode) {
      Array.prototype.forEach.call(noeud.parentNode.children, function (voisin) {
        if (voisin === noeud || voisin.tagName === 'SCRIPT') return;
        if (ouvert && !voisin.inert) {
          voisin.inert = true;
          voisin.setAttribute('data-entete-inerte', '');
        } else if (!ouvert && voisin.hasAttribute('data-entete-inerte')) {
          voisin.inert = false;
          voisin.removeAttribute('data-entete-inerte');
        }
      });
    }
  }

  bouton.addEventListener('click', function () {
    ouvrir(!estOuvert());
  });

  // Un lien du menu, ou « Rendez-vous » dans la barre, referme le menu avant d'agir.
  entete.addEventListener('click', function (e) {
    if (e.target.closest('a') && estOuvert()) ouvrir(false);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && estOuvert()) {
      ouvrir(false);
      bouton.focus();
    }
  });

  // Au passage du seuil (un téléphone qu'on pivote, une fenêtre qu'on élargit), la barre
  // et son bouton « Fermer » disparaissent : le menu se referme de lui-même, et si le
  // focus était dans l'en-tête, il passe au premier lien visible de la navigation.
  // Un élément focalisé qui devient masqué perd le focus avant que le passage du seuil
  // soit annoncé : on retient donc où était le dernier focus.
  var focusDansEntete = false;
  document.addEventListener('focusin', function (e) { focusDansEntete = entete.contains(e.target); });

  function auPassageDuSeuil() {
    if (auDessusDuSeuil.matches) {
      var actif = document.activeElement;
      var focusDedans = entete.contains(actif) || ((!actif || actif === document.body) && focusDansEntete);
      if (estOuvert()) ouvrir(false);
      if (focusDedans) {
        var liens = document.querySelectorAll('header.entete-ordinateur a[href]');
        for (var i = 0; i < liens.length; i++) {
          if (liens[i].getClientRects().length) { liens[i].focus(); break; }
        }
      }
    } else {
      positionner();
    }
  }
  if (auDessusDuSeuil.addEventListener) auDessusDuSeuil.addEventListener('change', auPassageDuSeuil);
  else if (auDessusDuSeuil.addListener) auDessusDuSeuil.addListener(auPassageDuSeuil);

  // Le sous-menu défile sur le côté. La page en cours est amenée à l'écran sans être
  // centrée : le lien qui la précède reste coupé net par le bord de l'écran, ce qui dit
  // qu'il y a d'autres pages de ce côté.
  var sousMenu = document.querySelector('[data-entete-sous-menu]');

  // Calculé à l'entrée sous le seuil et quand la largeur change : masqué (au-dessus du
  // seuil), le sous-menu n'a pas de largeur, et le calcul n'a pas de sens.
  function positionner() {
    if (!sousMenu || !sousMenu.clientWidth) return;
    var dernier = sousMenu.lastElementChild;
    dernier.style.marginRight = '';
    var enCours = sousMenu.querySelector('[aria-current]');
    var precedent = enCours && enCours.previousElementSibling;
    var voulu = 0;
    // Toute la ligne tient à l'écran : rien à faire défiler, rien à couper.
    var deborde = sousMenu.scrollWidth > sousMenu.clientWidth + 1;
    if (precedent && deborde) {
      var coupe = precedent.offsetLeft + precedent.offsetWidth / 2;
      // La page en cours doit tenir entière à l'écran, même si son libellé est long.
      var entiere = enCours.offsetLeft + enCours.offsetWidth + 16 - sousMenu.clientWidth;
      voulu = Math.max(coupe, entiere, 0);
      // En fin de liste, la ligne ne défile pas assez loin pour couper le lien précédent :
      // un blanc après le dernier lien lui en donne la course.
      var manque = voulu - (sousMenu.scrollWidth - sousMenu.clientWidth);
      if (manque > 0) {
        dernier.style.marginRight = (parseFloat(getComputedStyle(dernier).marginRight) + manque) + 'px';
      }
    }
    sousMenu.scrollLeft = voulu;
  }

  // Dès que la page a défilé, un filet sous la barre (_sass/ui-entete-mobile.scss) : un
  // repère en haut de page, surveillé par un IntersectionObserver.
  if ('IntersectionObserver' in window) {
    var repere = document.createElement('div');
    repere.className = 'repere-defilement';
    repere.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(repere, document.body.firstChild);
    new IntersectionObserver(function (entrees) {
      var e = entrees[entrees.length - 1];
      entete.classList.toggle('a-defile', !e.isIntersecting && e.boundingClientRect.top < 0);
    }).observe(repere);
  }

  if (!sousMenu) return;
  var largeur = window.innerWidth;
  window.addEventListener('resize', function () {
    // Le défilement vertical d'un téléphone change la hauteur, pas la largeur.
    if (window.innerWidth === largeur) return;
    largeur = window.innerWidth;
    positionner();
  });
  positionner();
  // Safari peut rendre au sous-menu, après coup, le défilement d'une visite précédente,
  // et la largeur des liens change quand les polices arrivent : la page en cours est
  // remise en place une fois la page chargée, et à chaque retour par l'historique.
  window.addEventListener('load', positionner);
  window.addEventListener('pageshow', positionner);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(positionner);
})();
