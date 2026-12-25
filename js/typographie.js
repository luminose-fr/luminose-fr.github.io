// La typographie française, pour les textes que les scripts posent après le chargement
// (messages d'erreur, récapitulatifs, créneaux). Les mêmes règles que
// _plugins/typographie.rb, qui traite les pages à la construction : seuls les espaces
// ordinaires déjà écrits deviennent insécables, et le premier du mois s'écrit « 1er ».
(function () {
  var FINE = '\u202F', INSECABLE = '\u00A0';
  var REGLES = [
    [/ ([?!;])/g, FINE + '$1'],
    [/ :(?=\s|$)/g, INSECABLE + ':'],
    [/« /g, '«' + INSECABLE],
    [/ »/g, INSECABLE + '»'],
    [/(\d) (€|%)/g, '$1' + INSECABLE + '$2'],
    [/(\d)€/g, '$1' + INSECABLE + '€'],
    [/(\d) h (\d)/g, '$1' + INSECABLE + 'h' + INSECABLE + '$2'],
    [/(\d) h\b/g, '$1' + INSECABLE + 'h'],
    [/(\d) (?=\d{3}\b)/g, '$1' + INSECABLE],
    [/(^|[^\d.,])1(?=[ \u00A0](?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|janv\.|févr\.|juil\.|sept\.|oct\.|nov\.|déc\.))/g, '$11er']
  ];
  var A_L_ABRI = /^(SCRIPT|STYLE|PRE|CODE|TEXTAREA)$/;

  function corriger(noeud) {
    var parent = noeud.parentNode;
    if (!parent || A_L_ABRI.test(parent.nodeName) || parent.isContentEditable) return;
    var avant = noeud.nodeValue, apres = avant;
    if (!/[ €]/.test(apres)) return;
    for (var i = 0; i < REGLES.length; i++) apres = apres.replace(REGLES[i][0], REGLES[i][1]);
    if (apres !== avant) noeud.nodeValue = apres;
  }

  function parcourir(racine) {
    if (racine.nodeType === 3) { corriger(racine); return; }
    if (racine.nodeType !== 1 || A_L_ABRI.test(racine.nodeName)) return;
    var marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = marcheur.nextNode())) corriger(n);
  }

  // Ce que les scripts de la page ont écrit avant l'arrivée de ce fichier (un prix, un récapitulatif).
  parcourir(document.documentElement);
  if (!('MutationObserver' in window)) return;
  new MutationObserver(function (changements) {
    changements.forEach(function (c) {
      if (c.type === 'characterData') corriger(c.target);
      else c.addedNodes.forEach(parcourir);
    });
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
})();
