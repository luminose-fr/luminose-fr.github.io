require "date"

module Jekyll
module FrenchDates
    MONTHS = {"01" => "janvier", "02" => "février", "03" => "mars",
            "04" => "avril", "05" => "mai", "06" => "juin",
            "07" => "juillet", "08" => "août", "09" => "septembre",
            "10" => "octobre", "11" => "novembre", "12" => "décembre"}
    DAYS = {"1" => "lundi", "2" => "mardi", "3" => "mercredi",
            "4" => "jeudi", "5" => "vendredi", "6" => "samedi",
            "7" => "dimanche"}

    def estDateFuture(date)
        date = time(date)
        now = time('now')
        if (date > now)
            true
        else
            false
        end
    end
    
            # http://man7.org/linux/man-pages/man3/strftime.3.html
    def dateFrancaise(date)
        day = time(date).strftime("%-d") # sans zéro ni espace en tête
        month = time(date).strftime("%m")
        year = time(date).strftime("%Y")
        day + "\u00a0" + MONTHS[month] + ' ' + year
    end

    def dateEvenement(date)
        date = time(date)
        day         = date.strftime("%-d") # sans zéro ni espace en tête (« samedi 6 février »)
        month       = date.strftime("%m")
        year        = date.strftime("%Y")
        '<span class="jour">' + day + '</span><span class="mois-annee">' + capitalize(MONTHS[month]) + ' <span class="annee">' + year + '</span></span>'
    end

    def dateEvenementTexte(date)
        date = time(date)
        day         = date.strftime("%-d") # sans zéro ni espace en tête (« samedi 6 février »)
        month       = date.strftime("%m")
        year        = date.strftime("%Y")
        day + "\u00a0" + MONTHS[month] + ' ' + year
    end

    # Les dates d'un stage, courtes, pour le sur-titre du ciel de l'inscription, qui ne
    # se coupe jamais (Florent, 20/12/2026) : « samedi 30 janvier » pour un jour ; sur
    # plusieurs, « 13 et 14 février », « 30 et 31 janvier, 1er février » jusqu'à trois
    # jours, « du 27 février au 2 mars » au-delà. Calculées ici, et non dans le script,
    # pour que la page les porte dès son premier affichage, sans que rien ne bouge.
    def datesCourtes(debut, fin)
        d = time(debut)
        f = fin.nil? || fin.to_s.empty? ? d : time(fin)
        j1 = Date.new(d.year, d.month, d.day)
        j2 = Date.new(f.year, f.month, f.day)
        quantieme = lambda { |j| j.day == 1 ? '1er' : j.day.to_s }
        mois = lambda { |j| MONTHS[format('%02d', j.month)] }
        return DAYS[j1.cwday.to_s] + ' ' + j1.day.to_s + "\u00a0" + mois.call(j1) if j2 <= j1
        jours = (j1..j2).to_a
        if jours.length > 3
            debut_texte = j1.month == j2.month ? quantieme.call(j1) : quantieme.call(j1) + "\u00a0" + mois.call(j1)
            return 'du ' + debut_texte + ' au ' + quantieme.call(j2) + "\u00a0" + mois.call(j2)
        end
        jours.chunk { |j| [j.year, j.month] }.map { |_, groupe|
            noms = groupe.map { |j| quantieme.call(j) }
            liste = noms.length > 1 ? noms[0..-2].join(', ') + ' et ' + noms[-1] : noms[0]
            liste + "\u00a0" + mois.call(groupe[0])
        }.join(', ')
    end

    def jourEvenement(date)
        date = time(date)
        day_number  = date.strftime("%u")
        day         = date.strftime("%-d") # sans zéro ni espace en tête (« samedi 6 février »)
        month       = date.strftime("%m")
        year        = date.strftime("%Y")
        capitalize(DAYS[day_number]) + ' ' + day + "\u00a0" + MONTHS[month] + ' ' + year
    end

    MOIS_ABREGES = {"01" => "janv.", "02" => "févr.", "03" => "mars",
            "04" => "avr.", "05" => "mai", "06" => "juin",
            "07" => "juil.", "08" => "août", "09" => "sept.",
            "10" => "oct.", "11" => "nov.", "12" => "déc."}

    # Le mois abrégé d'une date : « janv. » (la liste des évènements d'une fin de parcours).
    def moisAbrege(date)
        MOIS_ABREGES[time(date).strftime("%m")]
    end

    # L'heure en texte : « 9 h 30 », « 10 h 00 », avec des espaces insécables (17/12/2026).
    # Une heure pleine garde ses minutes, sur le site comme dans Gestion (Florent, 17/12/2026 :
    # « 11 h 00 », jamais « 11 h »). Les dates aussi : le jour et le mois ne se séparent pas.
    def heureTexte(date)
        time(date).strftime("%-H\u00a0h\u00a0%M")
    end

    # L'ancien nom, gardé pour les gabarits des stages : même texte, plus de « 10:00 ».
    def heure(date)
        heureTexte(date)
    end

    def datePublication(date)
        'Le ' + dateFrancaise(date) + ' à ' + heureTexte(date)
    end
    
    def datePublicationArticle(date)
        'Publié le ' + dateFrancaise(date)
    end
end
end

Liquid::Template.register_filter(Jekyll::FrenchDates)
