/**
 * La liste de sauvegarde : ce que les feuilles allégées gardent alors qu'aucun
 * fichier du site ne l'écrit en clair.
 *
 * Le retrait garde toute règle dont un sélecteur correspond à un mot du HTML
 * construit ou des scripts de js/. Une classe que personne n'écrit telle quelle
 * — composée par un script, posée par un outil extérieur, ou réservée à un état
 * du thème — serait retirée sans bruit. Elle s'inscrit ici, avec sa raison.
 *
 * Courte, et chaque entrée dit pourquoi elle est là. Si une entrée n'a plus de
 * raison, on la retire, et on relance la comparaison des pages.
 */

/** Des classes exactes. */
export const CLASSES = [
  // Posée par le script de reCAPTCHA sur son badge ; le site le masque.
  'grecaptcha-badge',
  // Les listes d'évènements (l'agenda, les pages d'un évènement) : composées seulement quand
  // un évènement est à venir. Agenda vide (après le retrait des stages d'essai, entre deux
  // stages), ses règles — qui portent aussi .jour et .payer-seance — seraient retirées, et
  // la construction de production s'arrêterait.
  'liste-evenements',
  // L'état sombre forcé par classe. Aucune bascule ne le pose aujourd'hui ;
  // _sass/ui-theme.scss et ui-campagne.scss l'ont prévu, il reste prêt.
  'theme-dark',
];

/** Des motifs : toute règle dont un sélecteur contient le motif est gardée entière. */
export const MOTIFS = [
  // L'état sombre forcé par attribut ([data-theme=dark]), comme pour theme-dark.
  // Bulma s'en sert aussi pour ses variables de thème.
  /data-theme/,
];

/**
 * Les classes que les feuilles du site (_sass/ui-*.scss) stylent, et qu'aucune
 * page n'emploie aujourd'hui : leurs règles sont retirées, et c'est voulu.
 * Le contrôle exige qu'une classe stylée par le site soit employée, sauvée
 * ci-dessus, ou déclarée ici : retirer de CLASSES une classe posée par un outil
 * extérieur fait donc échouer la construction, en la nommant.
 */
export const SANS_USAGE = [
  // Le gabarit « essentiel » (_layouts/essentiel.html) : sa dernière page, payer-seance.html,
  // a pris le gabarit des parcours (07/12/2026). Il reste, sans page.
  'ciel-compact', 'clairiere-centree',
  // Composées par les gabarits Liquid (« evenement-{{ type }} ») : dès qu'un évènement de
  // ce type est publié, la classe est dans le HTML construit et ses règles restent d'elles-mêmes.
  'evenement-hypnose', 'evenement-meditation', 'evenement-respiration-holotropique',
  // Le calendrier des évènements (mois, année) et son bouton, absents des pages actuelles.
  'annee', 'mois-annee', 'bt-evenements',
  // Le filet du récapitulatif de l'ancienne confirmation de l'Oracle, qui a pris la forme
  // commune des fins de parcours (13/12/2026).
  'border-top-white',
  // Les formulaires d'inscription et de paiement d'avant la refonte.
  'amount-input', 'inscription-rapide', 'with-push-confirmation',
  // Le panneau des évènements à venir des anciennes confirmations (_includes/push-confirmation.html),
  // remplacé par les évènements des fins de parcours ; seul un bandeau inemployé l'inclut encore.
  'push-confirmation',
  // Le titre à coche des anciennes confirmations (h1.icon-text) : la dernière, la fin de
  // l'inscription à une journée, a pris la forme des parcours (06/12/2026).
  'icon-text',
  // Le tableau de l'ancien questionnaire de santé (_includes/formulaires/respiration-holotropique/),
  // remplacé par celui du parcours de réservation.
  'no-wrap',
  // Des icônes de la police du site qu'aucune page n'affiche. La coche des titres de
  // réussite est un SVG au trait depuis le 17/12/2026 (_includes/coche.html) : seules les
  // maquettes emploient encore 'icon-confirmation'.
  'icon-chevron-droite', 'icon-etoile', 'icon-relations', 'icon-confirmation',
  // Des retouches de composants Bulma que le site n'emploie plus (tuiles, liens de menu
  // déroulant, infobulle à droite, demi-colonne sur ordinateur).
  'tile', 'is-ancestor', 'navbar-link', 'has-tooltip-right', 'is-half-desktop',
  // Des utilitaires du site restés sans usage.
  'heavy-purple-border', 'no-padding-right',
  // Le parcours de réservation : un bandeau de contexte prévu par les maquettes, qu'aucun
  // écran n'emploie plus.
  'res-contexte',
  // L'adresse du questionnaire de santé sur une ligne étroite : elle a pris la disposition
  // de la page de paiement, res-champs-ligne-large (19/12/2026).
  'res-champs-ligne',
  // Habillage « astres » (30/11/2026). Les pictogrammes des piliers de l'accueil et du
  // bandeau des témoignages ne sont plus affichés : leurs classes de la police du site
  // restent, sans page qui les emploie.
  'icon-temoignages', 'icon-bienveillance', 'icon-collaboration', 'icon-sablier', 'icon-transpersonnel',
  // L'étoile vide d'un témoignage (Font Awesome « far ») : composée par
  // _includes/bandeaux/bandeau-temoignages.html quand une note est sous cinq étoiles ;
  // aucune ne l'est aujourd'hui.
  'far',
  // Le tableau de l'ancien questionnaire de santé (_includes/formulaires/respiration-holotropique/),
  // qu'aucune page n'inclut plus, comme 'no-wrap'.
  'grille-sante',
  // Les anciennes pages de paiement (Stripe, et la fenêtre d'erreur de payer-seance.html),
  // remplacées le 02/12/2026 par le paiement Stancer de js/paiement.js.
  'payer-seance-form', 'coupon-container', 'titre', 'ps-seance-email', 'field-body', 'is-horizontal',
  'modal-card', 'modal-card-head', 'modal-card-title', 'modal-card-body', 'modal-close', 'is-info',
  // Employées par les seules maquettes (maquettes/), que la publication exclut depuis le
  // 13/12/2026 : l'étiquette au-dessus d'un titre, et la date, les étapes et l'encart
  // des confirmations maquettées.
  'res-avant-titre', 'confirmation-date', 'confirmation-suite-bloc', 'confirmation-suite',
  'confirmation-encart',
  // Le titre et la carte de l'ancienne confirmation de la lettre d'information, qui a pris
  // la forme commune des fins de parcours (13/12/2026) ; les maquettes les emploient encore.
  'confirmation-titre', 'confirmation-carte',
  // Écrits seulement quand un stage est à venir : les évènements sous une fin de parcours
  // (reservation/fin.html), et la phrase qui précède l'envoi d'une inscription. Agenda vide,
  // ils manquent au HTML ; ils reviennent, avec leurs règles, dès qu'un stage est publié.
  'res-fin-repere', 'res-fin-evenements', 'res-fin-evenement', 'res-fin-evenement-date',
  'res-fin-evenement-jour', 'res-fin-evenement-mois', 'res-fin-evenement-texte',
  'res-fin-evenement-titre', 'res-fin-evenement-detail', 'res-fin-agenda', 'res-avant-envoi',
];
