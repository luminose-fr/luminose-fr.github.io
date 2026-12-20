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
        day = time(date).strftime("%e") # leading zero is replaced by a space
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
