// Le sommaire des articles (conditions générales de vente) : il marque l'article en
// cours de lecture. Sans ce script, le sommaire reste une liste de liens.
(function () {
  var liens = document.querySelectorAll('.sommaire-articles a[href^="#article-"]');
  if (!liens.length) return;
  var parAncre = {};
  var entetes = [];
  liens.forEach(function (a) {
    var id = a.getAttribute('href').slice(1);
    var entete = document.getElementById(id);
    if (entete) { parAncre[id] = a; entetes.push(entete); }
  });

  function marquer(id) {
    liens.forEach(function (a) { a.removeAttribute('aria-current'); });
    if (parAncre[id]) parAncre[id].setAttribute('aria-current', 'true');
  }

  // L'article en cours : le dernier intitulé passé sous le haut de l'écran (un tiers).
  function enCours() {
    var limite = window.innerHeight / 3;
    var courant = entetes[0];
    for (var i = 0; i < entetes.length; i++) {
      if (entetes[i].getBoundingClientRect().top <= limite) courant = entetes[i];
      else break;
    }
    marquer(courant.id);
  }

  var attente = false;
  window.addEventListener('scroll', function () {
    if (attente) return;
    attente = true;
    window.requestAnimationFrame(function () { attente = false; enCours(); });
  }, { passive: true });
  enCours();
})();
