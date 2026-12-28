# Ce qui sort du site — le relevé

Relevé du 27/11/2026, sur `master` (6d9b05f), pour fonder la politique de la
recette (`src/regles.js`). Le site, construit comme la production le construit,
servi sur la machine locale ; chaque requête vers autre chose que la machine
locale interceptée avant de partir et notée, dès le premier chargement.

## Comment

- **Les 88 pages** chargées l'une après l'autre, chacune défilée jusqu'en bas.
- **Chaque formulaire** rempli de valeurs d'essai et envoyé : la lettre
  d'information, les questionnaires de santé, la découverte du breathwork.
- **La fenêtre de rendez-vous** ouverte : les boutons `.bt-prise-rdv`,
  `#bt-choix-nouveau-client`, `[id^=bt-seance-]`.
  *Depuis le 30/11/2026, cette fenêtre n'existe plus : les boutons `.bt-prise-rdv`
  sont des liens vers l'aiguillage du rendez-vous, `/rendez-vous.html`, une page
  parmi les autres, ou droit vers `/rendez-vous/rencontre.html`. L'essai en
  navigateur suit ces liens et parcourt l'aiguillage écran par écran.*
- **Les fenêtres et navigations** produites par script, notées.
- **La lecture du code** — `js/luminose.js`, `_includes/`, `_layouts/` — pour ce
  qu'un parcours ne déclenche pas : les paiements, les préconnexions ajoutées au
  survol, les redirections.

## Ce qui sort

| Origine | Nature | Quand | Classement |
| :--- | :--- | :--- | :--- |
| `i.ytimg.com` | images | vignettes des vidéos (4 pages) | **affichage** — `img-src` |
| `www.youtube-nocookie.com` | cadre | la vidéo, au clic (1 page) | **affichage** — `frame-src` |
| `www.youtube.com` | script, cadre | le lecteur sur appareil Apple (lite-youtube charge `iframe_api`) | **affichage** — `script-src`, `frame-src` |
| `www.luminose.fr` | document | les 6 pages de redirection (`jekyll-redirect-from`, adresse absolue) | **interne** — construites pour la recette, elles visent `recette.luminose.fr` |
| `hook.eu1.make.com` | fetch | les questionnaires (2 pages), le paiement, la confirmation de paiement | **service** — bloqué |
| `assets.calendly.com`, `calendly.com` | script, feuille, cadre | sur presque toutes les pages ; la fenêtre de rendez-vous | **service** — bloqué |
| `payment.stancer.com` | cadre, navigation | `payer-seance`, l'inscription à un stage : l'adresse vient de la réponse de l'API de gestion | **affichage**, par écart (03/12/2026) — `frame-src` seulement ; voir plus bas |
| `js.stripe.com` | script | cité par le code de paiement | **service** — bloqué |
| `api-recette.luminose.fr` | fetch | la lettre d'information (`POST /v1/newsletter`), depuis le 01/12/2026 : plus de formulaire Brevo ni de reCAPTCHA | **interne** — `connect-src`, l'API de gestion de recette |
| `www.googletagmanager.com` | script | 80 pages | **service** — bloqué |
| `api-eu.mixpanel.com`, `cdn.mxpnl.com` | xhr, script | 71 pages | **service** — bloqué |
| `fast.fonts.net` | feuille | le comptage de licence de Fonts.com (les polices sont servies par le site) | **service** — bloqué |
| `static.doubleclick.net`, `googleads.g.doubleclick.net`, `www.google.com` | préconnexion | ajoutées au survol d'une vidéo par lite-youtube | **service** — voir plus bas |

Les liens ordinaires — réseaux sociaux, partage, crédits des images — sont des
navigations que la personne choisit ; ils restent, sauf ceux qui mènent à un
service (Calendly, Stancer, Stripe, Make, Brevo…), rendus inertes.

## Les navigations par script

Toutes dépendent d'un appel que la politique bloque, ou restent internes :

- `window.location.href = urlEtapeDeux` (questionnaire) : interne, et seulement
  après une réponse de Make ;
- `_passerAuRendezVous` : interne, après une réponse de Make ;
- après le message de Calendly (`event_scheduled`) : interne, et Calendly ne
  charge pas ;
- `payer-seance` et l'inscription à un stage : l'adresse de Stancer vient de la
  réponse de l'API de gestion de recette (depuis le 03/12/2026, voir l'écart) ;
- `window.open` du partage sur les réseaux : neutralisé par le script de la
  marque vers toute origine non autorisée.

Aucune navigation par script vers un service ne peut aboutir, sauf celle vers la
page de paiement de Stancer (voir l'écart ci-dessous).

## Un écart : la page de paiement de Stancer (03/12/2026)

Décidé par Florent le 03/12/2026 : la page de paiement de Stancer s'affiche en
recette, pour essayer le paiement de bout en bout.

- **Pourquoi rien n'est débité.** L'API de gestion de recette
  (`api-recette.luminose.fr`, sa porte, qui mène à `gestion-luminose-worker-recette`)
  n'ouvre un paiement chez Stancer qu'avec une clé de test : hors production
  (`ENVIRONNEMENT = "recette"`), une clé réelle (`sprod_`) est refusée avant tout
  appel (`connexionStancer`, `workers/api/src/stancer-api.ts`, dépôt de gestion).
  Une page de paiement de test n'accepte que les cartes de test de Stancer.
- **Ce qui est ouvert.** `https://payment.stancer.com`, dans `frame-src` et nulle
  part ailleurs : la page dans la page, sur ordinateur. Sur téléphone, le site
  quitte la page pour celle de Stancer (`location.assign`, `js/paiement.js`) : une
  navigation de la page entière, que la politique ne régit pas, et qui n'a besoin
  de rien. Les adresses de paiement viennent des réponses de l'API de recette ;
  aucune n'est écrite dans les pages.
- **Ce qui reste fermé.** Tout le reste de Stancer : ni script, ni requête, ni
  formulaire, ni fenêtre (`window.open`) ; un lien écrit dans une page vers
  `stancer.com` reste inerte.
- **Le retour.** Stancer ramène la personne à l'adresse que gestion de recette lui
  donne (`PAGE_PAIEMENT`, `PAGE_INSCRIPTION`). Dans le cadre, une autre origine que
  Stancer est bloquée ; la page, elle, demande l'état du paiement à l'API toutes
  les quatre secondes et conclut sans ce retour.

## Ce que la politique ne peut pas retenir

- **Les préconnexions ajoutées par script** (`<link rel="preconnect">` que
  lite-youtube insère au survol, vers Google et DoubleClick). La politique de
  sécurité du contenu ne régit pas les préconnexions. Elles ouvrent une
  connexion et n'envoient aucune donnée de la page ; la réécriture retire
  celles qui sont écrites dans le HTML, pas celles-là.
- **YouTube et les polices de YouTube** gardent leurs échanges avec leur
  fournisseur une fois la vidéo lancée : c'est le prix de l'affichage.

## Ce qu'il faut savoir du site construit pour la production

`_includes/scripts.html` passe `environment: 'production'` à `App.init` quand
`JEKYLL_ENV` vaut `production`. Une branche construite comme la production
porte donc les adresses réelles de Make et la clé publique réelle de Stripe :
c'est la politique du Worker, pas la construction, qui les rend inertes.
