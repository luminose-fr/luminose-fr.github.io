// Le prix de l'Oracle (22/12/2026) : réglé dans Gestion, lu à GET /v1/oracle/prix, écrit nulle
// part sur le site. La page de l'Oracle porte data-prix-oracle (l'origine de l'API) sur ce qui
// contient le prix ; la page de commande appelle PrixOracle.lire depuis js/paiement.js.
// Sans réponse, aucun prix de secours : il pourrait différer du montant débité.
(function () {
  function lire(api) {
    var abandon = new AbortController();
    var delai = setTimeout(function () { abandon.abort(); }, 20000);
    return fetch(api + '/v1/oracle/prix', { signal: abandon.signal, credentials: 'omit' })
      .then(function (r) { return r.status === 200 ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (r) {
        clearTimeout(delai);
        return r && r.ok === true ? { prix: r.prix_centimes, port: r.port_centimes } : null;
      });
  }
  // « 35 € », « 39,50 € » ; avec toujours, « 35,00 € » : les montants d'une colonne s'alignent.
  function euros(centimes, toujours) {
    return (centimes / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: toujours || centimes % 100 ? 2 : 0 });
  }
  window.PrixOracle = { lire: lire, euros: euros };

  var blocs = document.querySelectorAll('[data-prix-oracle]');
  if (!blocs.length) return;
  lire(blocs[0].dataset.prixOracle).then(function (p) {
    Array.prototype.forEach.call(blocs, function (bloc) {
      Array.prototype.forEach.call(bloc.querySelectorAll('[data-prix]'), function (el) { el.textContent = p ? euros(p.prix) : ''; });
      Array.prototype.forEach.call(bloc.querySelectorAll('[data-avec-prix]'), function (el) { el.hidden = !p; });
      Array.prototype.forEach.call(bloc.querySelectorAll('[data-sans-prix]'), function (el) { el.hidden = !!p; });
    });
  });
})();
