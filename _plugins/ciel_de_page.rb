# Le ciel d'une page : son titre passe dans le ciel, au-dessus de l'horizon.
#
#   {% assign ciel = content | ciel_de_page %}
#   {{ ciel.titre }}    le premier <h1> du contenu, et son chapeau (<p class="subtitle">)
#                       s'il le suit immédiatement ;
#   {{ ciel.corps }}    le contenu, sans eux ;
#   {{ ciel.banniere }} vrai quand le contenu commence par une image (une image seule,
#                       ou le résumé d'un article) : elle passe au-dessus de l'horizon.
#
# Les pages ne changent pas : le titre est pris dans le contenu rendu, par les gabarits
# « colonne » et « default » (_layouts/). Sur les articles, les liens de partage, qui
# précèdent le résumé, passent après lui : l'image du résumé touche l'horizon.
# Sans <h1>, rien ne bouge : le titre reste vide, le corps est le contenu.
module CielDePage
  H1 = %r{<h1\b[^>]*>.*?</h1>}m
  CHAPEAU = %r{\A\s*<p class="subtitle"[^>]*>.*?</p>}m
  PARTAGE = %r{\A\s*<div class="liens-partager">.*?</div>\s*</div>\s*</div>}m
  RESUME = %r{\A\s*<div class="columns summary-container">.*?<div class="column is-7[^"]*">.*?</div>\s*</div>}m
  IMAGE = %r{\A\s*<(span|p|figure)\b[^>]*>\s*(<picture\b.*?</picture>|<img\b[^>]*>)\s*</\1>}m

  def ciel_de_page(contenu)
    contenu = contenu.to_s
    m = H1.match(contenu)
    return { 'titre' => '', 'corps' => contenu, 'banniere' => false } unless m

    avant = m.pre_match
    titre = m[0]
    apres = m.post_match
    if (c = CHAPEAU.match(apres))
      titre += c[0]
      apres = c.post_match
    end
    if (p = PARTAGE.match(apres)) && (r = RESUME.match(p.post_match))
      apres = r[0] + p[0] + r.post_match
    end
    banniere = !RESUME.match(apres).nil? || !IMAGE.match(apres).nil?
    { 'titre' => titre, 'corps' => avant + apres, 'banniere' => banniere }
  end
end

Liquid::Template.register_filter(CielDePage)
