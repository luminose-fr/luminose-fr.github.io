# La typographie française, posée à la construction sur toutes les pages HTML
# (Florent, 20/12/2026) : les espaces qui ne doivent pas se couper en fin de ligne.
#
#   « ? », « ! », « ; »  : espace fine insécable avant (U+202F) ;
#   « : »                : espace insécable avant (U+00A0) ;
#   « … »                : espace insécable à l'intérieur des guillemets ;
#   35 €, 20 %, 5 000    : le nombre ne se sépare pas de son unité ni de ses milliers ;
#   11 h 00              : l'heure reste d'un bloc ;
#   1er février          : le premier du mois ne s'écrit pas « 1 février » ;
#   160€                 : l'espace qui manque devant € est ajouté.
#
# Hors du premier du mois et de l'euro collé, seuls les espaces ordinaires déjà écrits sont changés : aucun
# espace n'est ajouté ni retiré, aucun mot ne change. Le texte des balises seulement : ni
# les attributs (une adresse, une description), ni <script>, <style>, <pre>, <code>,
# <textarea>.
# Les sources ne bougent pas : un nouveau texte suit la règle sans qu'on y pense.
module Typographie
  FINE = "\u202F"
  INSECABLE = "\u00A0"
  ESPACE = /[ \u00A0]/
  JETONS = %r{(<!--.*?-->|<[^>]*>)}m
  A_L_ABRI = %w[script style pre code textarea].freeze

  REGLES = [
    [/ ([?!;])/, "#{FINE}\\1"],
    [/ :(?=\s|$|<)/, "#{INSECABLE}:"],
    [/« /, "«#{INSECABLE}"],
    [/ »/, "#{INSECABLE}»"],
    [/(\d) (€|%)/, "\\1#{INSECABLE}\\2"],
    [/(\d)€/, "\\1#{INSECABLE}€"],
    [/(\d) h (\d)/, "\\1#{INSECABLE}h#{INSECABLE}\\2"],
    [/(\d) h\b/, "\\1#{INSECABLE}h"],
    [/(\d) (?=\d{3}\b)/, "\\1#{INSECABLE}"],
    [/(?<![\d.,])1(?=[ \u00A0](?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|janv\.|févr\.|juil\.|sept\.|oct\.|nov\.|déc\.))/, "1er"],
  ].freeze

  def self.texte(t)
    REGLES.reduce(t) { |s, (motif, remplacement)| s.gsub(motif, remplacement) }
  end

  def self.html(contenu)
    abri = nil
    contenu.split(JETONS).map do |morceau|
      if morceau.start_with?('<')
        if abri.nil? && (m = morceau.match(/\A<(#{A_L_ABRI.join('|')})\b/i))
          abri = m[1].downcase
        elsif abri && morceau.match?(%r{\A</#{abri}\s*>}i)
          abri = nil
        end
        morceau
      elsif abri
        morceau
      else
        texte(morceau)
      end
    end.join
  end
end

Jekyll::Hooks.register [:pages, :documents], :post_render do |doc|
  next unless doc.output_ext == '.html' && doc.output
  doc.output = Typographie.html(doc.output)
end
