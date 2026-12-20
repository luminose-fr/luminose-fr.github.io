# Le sommaire d'une page à articles numérotés (les conditions générales de vente).
#
#   {% assign articles = ciel.corps | articles_de_page %}
#   {% for a in articles %} {{ a.ancre }} {{ a.numero }} {{ a.titre }} {% endfor %}
#
# Il est lu dans les titres eux-mêmes, <h2 id="article-N">Article N – Titre</h2> :
# un titre changé change le sommaire, et le sommaire ne peut pas mentir.
module SommaireArticles
  TITRE = %r{<h2 id="(article-(\d+))">Article \d+ – (.*?)</h2>}m

  def articles_de_page(contenu)
    contenu.to_s.scan(TITRE).map do |ancre, numero, titre|
      { 'ancre' => ancre, 'numero' => numero, 'titre' => titre.strip }
    end
  end
end

Liquid::Template.register_filter(SommaireArticles)
