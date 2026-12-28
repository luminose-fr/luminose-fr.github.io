class PageDrop < Liquid::Drop
    def initialize(page)
      @page = page
    end
  
    def inscription
      estLienExterne = false
      if @page.data['url_inscription'] != nil
        urlProtocol = @page.data['url_inscription'].split('://').first
        if (urlProtocol == 'https' or urlProtocol == 'http')
          estLienExterne = true
        end
      end
      if estLienExterne 
        output = '<a href="' + @page.data['url_inscription'] + '" target="_blank" class="button is-primary" data-track="bt_inscription_externe">S\'inscrire</a>'
      else
        url = @page.data['url_inscription'].to_s
        if url == '' or url.include?('/stages/inscription.html') or url.include?('/respiration-holotropique/inscription-etape-1.html')
          # Un seul parcours d'inscription (Florent, 07/12/2026) : la page avec le
          # questionnaire de santé si le stage le demande, celle sans lui sinon.
          # Même choix que _includes/reservation/stage-sante.html.
          page = questionnaire_sante? ? '/respiration-holotropique/inscription-etape-1.html' : '/stages/inscription.html'
          output = '<a href="' + page + '?notion_page_id=' + @page.data['notion_page_id'].to_s + '" class="button is-primary" data-track="bt_inscription_breathwork">S\'inscrire</a>'
        else
          output = '<a href="' + @page.data['url_inscription'] + '" class="button is-primary" data-track="bt_inscription_interne">S\'inscrire</a>'
        end
      end
      output
    end

    # La case « Questionnaire de santé » du stage (questionnaire_sante, publiée par Make) ;
    # tant qu'elle n'est pas publiée, un stage de breathwork holotropique le demande.
    def questionnaire_sante?
      valeur = @page.data['questionnaire_sante']
      if valeur.nil? or valeur.to_s.strip == ''
        @page.data['category'] == 'respiration-holotropique'
      else
        valeur == true or ['oui', 'true'].include?(valeur.to_s.strip.downcase)
      end
    end
end

Jekyll::Hooks.register :documents, :post_init do |document|
  # Vérifiez que le document appartient à la collection "evenements"
  if document.collection.label == 'evenements'
    # Associez le Drop personnalisé au document
    document.data['boutons_evenements'] = PageDrop.new(document)
    #Jekyll.logger.info "DEBUG", "Drop ajouté à un événement : #{document.path}"
  end
end