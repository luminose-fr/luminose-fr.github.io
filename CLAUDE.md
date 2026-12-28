# CLAUDE.md — Site Luminose (luminose.fr)

Ce fichier définit les règles à respecter pour toute intervention sur ce site.
Il prime sur toute habitude ou convention générale. En cas de doute : demander à Florent, ne pas trancher seul.

## Contexte

Site Jekyll de **Luminose**, la pratique de **Florent Jaouali, thérapeute** à Villefranche-de-Lauragais (31). Pratique : clarification verbale, hypnose, méditation, breathwork holotropique — dans le cadre de parcours d'accompagnement (pas de séances ponctuelles).

Un chantier de refonte progressive est en cours. Chaque étape fait l'objet d'un brief séparé fourni par Florent. Ne pas anticiper les étapes suivantes.

**Ce dépôt est public.** Les briefs de travail ne sont **jamais committés** dans le dépôt (les garder hors du répertoire git, ou ajouter leur emplacement au `.gitignore`). Ne jamais écrire dans le dépôt d'informations de stratégie commerciale, de tarification interne ou de données personnelles de clients.

## Identité et positionnement

- L'identité de Florent est **« thérapeute »** (décision de Florent du 13/12/2026 ; il était auparavant « psychopraticien transpersonnel », titre qui ne s'emploie plus). Ne jamais le désigner comme « hypnothérapeute » dans les contenus rédigés (H1, corps de texte, signatures). L'hypnose est un outil et un mot-clé de recherche, pas une identité.
- Le mot « hypnose » reste légitime et souhaitable dans les `title`, `meta description` et URL des pages concernées (référencement).
- Le modèle est le **parcours** : premier échange offert de 20 minutes, puis accompagnement dans la durée. Aucun contenu ne doit présenter les séances comme un produit à l'unité.
- **Une exception, décidée par Florent le 06/10/2026** : une séance de découverte du breathwork holotropique, sans suite, est possible — toujours après le questionnaire de santé et l'échange de 20 minutes. Elle a sa landing de campagne, `respiration-holotropique/decouverte.html` (layout `campagne`, sans navigation ; au téléphone, l'en-tête reste en haut de l'écran avec le bouton de réservation), puis trois étapes : `decouverte-rendez-vous.html` (le rendez-vous, pris sur le site, type `rencontre_breathwork`), `decouverte-questionnaire.html` (le questionnaire de santé), `decouverte-confirmation.html`.

## Règles terminologiques

### Breathwork holotropique / respiration holotropique
- **« breathwork holotropique »** = terme de marque : menus, H1, corps de texte.
- **« respiration holotropique »** = conservé dans les `title`, `meta description`, URL existantes (référencement) et en apposition pédagogique à la première occurrence d'une page : « le breathwork holotropique (respiration holotropique) ».
- Ne jamais renommer une URL existante contenant « respiration-holotropique ».

### Vocabulaire de la pratique
Termes en usage : *échange*, *entretien préalable*, *accompagnement*, *parcours*, *respirant / accompagnant* (rôles en breathwork de groupe), *intégration*, *séance d'intégration*. Utiliser « les personnes que j'accompagne », « consultant » ou « client » — jamais « patient ».

### « Échange » et « entretien préalable » (règle de Florent du 30/11/2026)
- **L'échange** (20 minutes, offert) est la première étape de tout travail **individuel** : accompagnement, breathwork individuel, séance de découverte. Un seul nom pour cette étape. Son bouton : « Réserver mon échange offert », partout.
- **L'entretien préalable** est réservé aux **inscriptions à un stage ou à une journée de groupe avec breathwork**, où il est obligatoire.
- Les trois libellés d'entrée du rendez-vous (« Rendez-vous » dans l'en-tête pour téléphone, « Prendre un rendez-vous » sur les boutons, « Prendre rendez-vous » en titre de l'aiguillage) ne sont pas tranchés : ne pas les changer.

### Règle du sujet grammatical (vocabulaire médical)
Florent est thérapeute, pas professionnel de santé. Par rigueur et conformité, le site ne doit jamais le présenter comme accomplissant un acte médical. Les termes comme *diagnostic*, *cabinet*, *clinique* ne sont pas interdits, mais leur sujet grammatical doit toujours être un professionnel de santé ou rester générique.
- À éviter : « mon cabinet », « je diagnostique », « ma clinique ».
- Correct : « diagnostiqué par un professionnel de santé », « en séance, à Villefranche-de-Lauragais », « mon espace d'accompagnement », « la question que se posent les cliniciens ».

## Ton et style éditorial

- Conversationnel et oral, paragraphes courts, chaleur sobre et retenue.
- Métaphores filées bienvenues (le site en utilise : navigation maritime, jardin, colocataire, musique intérieure).
- **Jamais d'emojis.**
- Aucune promesse de résultat thérapeutique ni de guérison garantie. On décrit un cadre, une pratique, un chemin — pas un résultat.
- Français impeccable : relire l'orthographe de chaque texte ajouté ou modifié.
- **La typographie française se pose à la construction** (Florent, 20/12/2026) : espace fine insécable avant `?`, `!`, `;` ; insécable avant `:`, dans `« … »`, entre un nombre et `€`, `%`, ses milliers, et dans `11 h 00`. On écrit des espaces ordinaires : `_plugins/typographie.rb` les remplace dans le texte de toutes les pages, `js/typographie.js` dans ce que les scripts affichent. Les e-mails de Gestion suivent les mêmes règles.

## Conventions techniques

- **Jekyll** ; CSS basé sur **Bulma** (`columns`, `column is-5`, `button is-white is-medium`, `section`, `container`…).
- Articles dans `_posts/`, layout `colonne`. Frontmatter type : `layout`, `title`, `image_name`, `section`, `category`, `tag`, `description`, `summary`.
- Includes récurrents : `liens-partage.html`, `bandeaux/bandeau-auteur.html`, `bandeaux/bandeau-temoignages.html`, `bandeaux/bandeau-plus-loin-hypnose.html`. Tag custom : `{% bouton_rendez_vous is-white %}`.
- Images du blog : `/images/blog/{image_name}.jpg` + variante `@2x`.
- **La navigation** : ses liens (premier niveau, second groupe, sous-menus des rubriques) sont décrits **une seule fois**, dans `_data/navigation.yml`. `_includes/navigation.html` en fait deux rendus : l'en-tête d'origine à partir de 769 px, et **sous 769 px l'en-tête pour téléphone** (`_includes/entete-telephone.html`, `_sass/ui-entete-mobile.scss`, `js/entete-mobile.js`) — une barre de 60 px collée en haut, un menu du premier niveau, le sous-menu de la rubrique sur une ligne. Une seule des deux variantes existe à une largeur donnée : l'autre est masquée en entier, par des requêtes exactement complémentaires (`is-hidden-tablet` / `not screen and (min-width: 769px)`). Ne pas écrire de lien de navigation ailleurs que dans `_data/navigation.yml`.
- **Une page nouvelle** déclare sa rubrique par `section` dans son front matter : elle figure dans un sous-menu si cette `section` est celle d'un lien de `sous_menus`, et son lien parent devient actif si elle est dans les `sections` d'un lien du menu. Sans `section` connue (un article, une page légale), la page a la barre et le menu, sans sous-menu.
- **Le menu pour téléphone rend la page inerte** par l'attribut `inert`, sans solution de rechange : Safari 15.5, Chrome 102, Firefox 112 et suivants.
- Encodage **UTF-8** partout. Vérifier qu'aucune modification n'introduit de caractères mal encodés.
- Après toute modification : `jekyll build` (ou `bundle exec jekyll build`) doit passer sans erreur ni warning nouveau.
- **Les feuilles publiées sont allégées à la construction.** `scripts/construire.sh` (celui qu'appelle le workflow de publication) fait `jekyll build`, puis retire de `css/critical.css` et `css/main.css` les règles qu'aucune page ni aucun script de `js/` n'emploie. Les sources Sass ne changent pas.
- Une classe qu'un script compose sans l'écrire en clair, ou qu'un outil extérieur pose dans la page (Calendly, reCAPTCHA…), s'ajoute à la liste de sauvegarde, `scripts/alleger/sauvegarde.mjs`, avec sa raison. Une classe stylée dans `_sass/ui-*.scss` qu'aucune page n'emploie plus s'y déclare sans usage.
- Sinon, le contrôle de la construction échoue, et la publication avec : son message nomme la classe et dit quoi faire.
- `./run.sh` sert les feuilles complètes, sans retrait. Pour voir le site tel qu'il sera publié : `./scripts/construire.sh` (outils : `npm ci --prefix scripts/alleger`). Pour comparer deux constructions page par page : `_ai_helpers/comparer-pages/`.

- **Les couleurs sont des propriétés CSS**, définies une fois par thème dans `_sass/ui-theme.scss` (`--fond`, `--surface`, `--fort`, `--texte`, les traits, le ciel, le soir, la nuit…). Les règles ne connaissent que ces propriétés : **un seul jeu de règles**, le thème sombre ne surcharge rien, il change des valeurs. Il suit `prefers-color-scheme` ; `[data-theme=dark]` et `.theme-dark` en restent des entrées. Deux zones changent l'encre de ce qu'elles portent : `.zone-ciel` et `.zone-nuit` (ivoire et lavande). Pas de `color-mix()`, pas d'imbrication CSS, pas de `:has()` sans repli : les teintes s'écrivent en dur.
- **Les formes** : boutons et champs en pilule (48 px dans un contenu, 44 dans l'en-tête, 56 pour l'action principale) ; étiquettes (`.is-styled-tag`, `.tag`, `.category`) en petits rectangles teintés à 8 px, sans contour ; cartes à 24, 28 ou 32 px, détachées par l'ombre (clair) ou un filet (sombre) ; une carte cliquable porte un chevron ; liens de retour : un chevron fin et le libellé, sans pastille ; focus de 2 px, décalé de 3 px ; toute cible fait 44 px au moins ; un lien dans un texte est souligné.
- **Les motifs**, tirés du logo et dessinés en CSS : le croissant (jamais de soleil), l'étoile à quatre branches (puces, piliers, notes), la lune qui croît, l'horizon (une arche régulière, `horizon()` de `_sass/ui-variables.scss` : 40 px de haut sur téléphone, 84 px sur ordinateur ; dans les pages de parcours, 24 et 56 px). Le titre d'une page est dans le ciel : les gabarits `colonne`, `default` et `essentiel` le prennent dans le contenu (`_plugins/ciel_de_page.rb`) ; la première image passe au-dessus de l'horizon.
- **Les feuilles** : `_sass/ui-critical.scss` (le premier écran : typographie, boutons, en-tête, ciel, horizon) et `_sass/ui-contenu.scss` (le contenu du premier écran) sont dans les deux feuilles ; `ui-shared.scss` porte le reste, `ui-accueil.scss` l'accueil, `ui-campagne.scss` et `ui-reservation.scss` les pages sans navigation. Sans `main.css`, chaque gabarit affiche déjà son en-tête, son ciel, son titre et son horizon.
- **Le rendez-vous** : `{% bouton_rendez_vous %}` rend un lien vers l'aiguillage, `/rendez-vous.html` ; `{% bouton_echange_offert %}`, vers la réservation de l'échange, `/rendez-vous/rencontre.html`. L'aiguillage a quatre écrans, un par ancre (`#choix`, `#nouveau-client`, `#deja-client`, `#seance-adulte`), affichés **sans script** par `:target`. L'ancre `#prise-rdv`, sur n'importe quelle page, reste une entrée : `_includes/head.html` renvoie vers l'aiguillage, paramètres de l'adresse nettoyée compris.

## Les règles de Florent — à suivre sans qu'il les rappelle (19/12/2026)

Elles viennent de la rétro-analyse du 19/12/2026 : ce sont les dix règles qu'il a dû répéter le
plus souvent, plus celle de la production. Les mêmes figurent dans les règles de gestion et dans
celles du site : elles valent pour les deux projets.

1. **Un seul dossier par projet.** Gestion : `~/Sites/gestion.luminose.fr` (VM :
   `~/Shared/Sites/gestion.luminose.fr`). Site : `~/Sites/luminose.fr` (VM :
   `~/Shared/Sites/luminose.fr`). Ni worktree, ni clone, ni copie à côté. Un garde-fou le refuse
   (`tools/garde-fous/` de gestion, pour les deux dépôts) : ne pas chercher à le contourner.
2. **Ce que Claude peut faire, il le fait.** Commandes sur la VM, mise en recette, essais,
   fusions, captures : Claude les lance lui-même. Il ne demande à Florent que ses secrets, ses
   yeux sur une décision, et son accord pour la production. Jamais « lance cette commande ».
3. **Fusionner, puis nettoyer, dans le même fil.** Une branche annexe est fusionnée puis
   supprimée (locale et GitHub), et rien ne reste à côté. Florent n'a pas à le demander.
4. **La recette en autonomie, la production jamais sans son accord écrit.** En recette, Claude
   fusionne, déploie et vérifie seul. En production, rien sans un accord écrit de Florent dans
   le fil, pour ce geste-là.
5. **`master` du site, c'est la production** (GitHub Pages publie `master`). On ne fusionne et
   on n'envoie rien sur `master`, sauf le jour de la bascule, avec l'accord écrit de Florent.
   Garde-fou automatique, côté Claude et côté git.
6. **Homogène partout, sans qu'il le demande.** Une correction s'applique à tous les endroits
   où le même motif existe, dans les deux projets. Une page se règle sur ses voisines
   (navigation, titres, champs, confirmations). Une heure s'écrit « 11 h 00 », une adresse
   met le code postal et la ville sur une ligne : un test refuse toute autre façon.
7. **Dire ce qui reste à faire, sans qu'on le demande.** Chaque fin de travail dit ce qui est
   fusionné, en recette, en production, et ce qui reste.
8. **Ne pas réorganiser un écran à sa place.** On ajoute ce qui est demandé dans l'écran tel
   qu'il est ; une refonte se propose, elle ne se fait pas d'office.
9. **Le paramétrage vit dans la console, sans repli.** Pas de réglage dans un fichier ET dans la
   console. Un réglage absent se voit à l'écran (« À saisir ») là où il agit, au lieu d'un
   fonctionnement silencieusement dégradé.
10. **Supprimer plutôt que garder.** Une page, une redirection, un écran ou un code qui ne sert
    plus s'enlève ; on ne le laisse pas « au cas où ».
11. **La réservation se fait en entier sur le site.** Coordonnées, créneau, questionnaire de
    santé et paiement dans le même parcours ; le lien envoyé par message est l'exception. Les
    parcours filtrent les inscriptions incomplètes.
12. **Tout changement de process se montre dans les flux** (27/12/2026). Une condition, une étape,
    un envoi, un délai ou un refus ajouté, changé ou retiré, sur le site ou dans Gestion, se
    reporte dans le même travail sur les diagrammes de Gestion (`packages/pratique/src/parcours.ts`,
    et `flux.ts` pour un envoi). Un contrôle le rappelle dans les deux projets : il échoue tant
    que les diagrammes n'ont pas été relus. On ne note la relecture qu'après l'avoir faite. Ici :
    `node scripts/flux/relire.mjs`, puis `--relu` ; `scripts/construire.sh` le lance.

**Avant « c'est fait » : regarder l'écran.** Tout écran modifié se capture (360, 390 et 1280 px,
clair et sombre) et Claude regarde les captures avant d'annoncer quoi que ce soit. Après chaque
mise en recette, l'essai qui suit doit passer (la page s'affiche, aucune erreur).

### Comment écrire à Florent

- **8 lignes au plus**, en quatre rubriques : **Fait** / **Non fait** / **Non vérifié** /
  **Décision attendue de toi**. Une rubrique vide s'écrit « rien ».
- On parle de **ce qu'il verra à l'écran**, en nommant le projet (gestion ou le site). Pas de
  noms de fichiers, de commandes, de branches ni de liste de tests, sauf s'il les demande.
- On ne raconte pas ce qu'on a essayé. Le détail va dans le journal,
  `~/Sites/_journal/<projet>/AAAA-MM-JJ-<sujet>.md` (hors dépôt), qu'il n'ouvre que s'il le veut.

### Ce que Claude lance seul, en recette

Depuis le Mac, par `ssh flornet@192.168.64.4`, dans `~/Shared/Sites/luminose.fr`, quelle que
soit la branche de ce dossier (rien n'y est touché) :

```
RECETTE_SANS_CLAVIER=1 _recette/mettre-en-recette.sh luminose-version-2027   # mise en recette
node ../gestion.luminose.fr/tools/ecran/captures.mjs site /rendez-vous.html  # captures à regarder
git push origin luminose-version-2027                                         # le Mac n'a pas d'accès à GitHub
```

La mise en recette construit, déploie, contrôle, puis ouvre l'accueil et la prise de
rendez-vous dans un vrai navigateur : si cet essai échoue, elle n'est pas finie.


## Workflow Git

- Le site est publié par **GitHub Pages** depuis la branche de production. **Ne jamais committer directement dessus.**
- **Toute session travaille sur la branche `luminose-version-2027`**, la prochaine version du site (refonte, habillage, réservation, newsletter, mesure, paiement). Un commit par tâche, messages clairs en français.
- Une branche annexe seulement si c'est nécessaire (deux fils sur les mêmes fichiers, un essai à jeter) : partie de `luminose-version-2027`, fusionnée dedans, puis supprimée aussitôt (locale et GitHub). Jamais de dossier de travail supplémentaire (ni worktree, ni second clone) pour elle.
- `luminose-version-2027` n'est fusionnée dans `master` qu'après validation visuelle complète par Florent (desktop et mobile, thèmes clair et sombre), le jour de la bascule.
- À la fin de chaque session : `bundle exec jekyll build` sans erreur, puis pousser la branche et résumer les changements — ne pas merger soi-même sauf instruction explicite.

## Recette

Une branche se regarde avant d'être fusionnée sur **https://recette.luminose.fr** :
le site construit comme la production le construit, servi par un Worker
Cloudflare (`_recette/`) qui le ferme, le rend inerte et le signale.

**Ses quatre garanties**, que tout changement doit garder :

1. **Fermée par défaut.** 401 partout sans le mot de passe (secret
   `RECETTE_MOT_DE_PASSE`, posé par `wrangler secret put`). Secret absent : 401
   partout aussi. Ni workers.dev, ni aperçu, ni adresse de version.
2. **Jamais indexée.** 401, plus `X-Robots-Tag: noindex, nofollow` sur toute
   réponse, la balise robots dans chaque page, un `robots.txt` qui interdit tout,
   pas de sitemap. Un écart, décidé par Florent le 27/11/2026 : le « robots.txt
   géré » de la zone Cloudflare reste activé (il bloque les robots d'IA, production
   comprise). Il place son bloc — dont `User-agent: *` / `Allow: /` — devant le
   nôtre, et répond même sans mot de passe. Les pages, elles, restent en 401 et
   noindex ; `controler.sh` vérifie que notre `Disallow: /` suit ce bloc.
3. **Inerte.** Rien ne part vers Make, Calendly, Stripe, Stancer, Brevo, Tag
   Manager, Google Ads ni Mixpanel : la politique de sécurité du contenu du
   Worker les bloque, et les liens vers ces services sont rendus inertes. Rien
   n'est mesuré en recette. Un écart, décidé par Florent le 03/12/2026 : le paiement
   mène à la page de Stancer (`https://payment.stancer.com`, en plein onglet, comme en
   production), avec la clé de test de la recette ; rien n'y est débité.
4. **Reconnaissable.** La pastille « Recette » sur chaque page ; la toucher
   montre la branche, le commit, et les appels bloqués.

**Qui la met en recette : Claude ou Florent** (Florent, 19/12/2026), depuis la VM,
dans le dossier du site tel qu'il est : `_recette/mettre-en-recette.sh <branche>`
(`--essai` pour tout voir sans rien déployer ; `RECETTE_SANS_CLAVIER=1` pour que le
mot de passe se lise dans `~/.recette-mdp`, sans clavier). L'outil de la recette est
celui de `master`, extrait à part : le dossier peut rester sur la branche de travail.
Une session ne lance `wrangler` que par ce script, et jamais pour la production.

**Pas de « si recette » dans le site.** Le site ne sait pas qu'il est en
recette : `_config.recette.yml`, chargé en second, ne change que des adresses,
et `_recette/comparer.sh` le prouve. Ses clés :

- `url` : `https://recette.luminose.fr` ;
- `environnement` : `recette` (absente en production) ;
- `api_origine` : l'origine de l'API de gestion, `https://api-recette.luminose.fr`
  en recette. Un template qui appelle l'API écrit
  `{{ site.api_origine | default: "https://api.luminose.fr" }}`, jamais une
  adresse en dur.

**Une origine nouvelle, nécessaire à l'affichage** (une police, un lecteur, des
images d'un tiers), s'ajoute dans `_recette/src/regles.js`, dans sa seule
directive, avec ses essais. Sans quoi la recette la bloque, et c'est voulu : un
service ne s'y ajoute jamais.

Le détail : `_recette/RELEVE.md` (ce qui sort du site), et les essais de
`_recette/test/` (`npm test` dans `_recette/`, sur la VM).

## Garde-fous absolus

1. **Ne jamais casser une URL existante.** Tout renommage ou déplacement exige une redirection 301 (ou équivalent selon l'hébergeur).
2. **Ne jamais créer, modifier ou inventer un témoignage.** Les témoignages existants ne se retouchent pas (orthographe comprise) sans validation explicite.
3. **Ne pas toucher** aux contre-indications médicales (pages breathwork, événements) ni au `questionnaire-sante` sans validation explicite de Florent.
4. Ne pas modifier les tarifs, durées ou conditions d'annulation sans instruction explicite.
5. Rester dans le périmètre du brief de la phase en cours. Signaler ce qui semble manquer plutôt que l'improviser.

## Palettes

Deux palettes, deux usages : ne pas les mélanger.

**Interface** (fonds, cartes, boutons, liens) — habillage « astres » du 30/11/2026, celle de `_sass/ui-theme.scss`, qui fait foi (`_sass/ui-variables.scss` en garde les valeurs) :

| Rôle | Clair | Sombre |
| :--- | :--- | :--- |
| Sol de la clairière | `#F6F1FD` | `#1A0F29` |
| Carte | `#FFFFFF` | `#261640` |
| Encre forte (titres, boutons pleins, liens) | `#2A1845` | `#FBEFE3` |
| Texte | `#54407A` | `#C3ABE0` |
| Ciel, du haut vers le bas | `#4D2F75` → `#6A4696` | `#3B2462` → `#54357F` |
| Soir ; bas du soir | `#3A2360` ; `#2B1A47` | `#2E1C4E` ; `#22143A` |
| Nuit | `#1A0F29` | `#120A1D` |
| Encart teinté · étiquette · jour libre · catégorie | `#E8E2F0` · `#ECEAEE` · `#EEEDF0` · `#DED7E7` | `#2A1F36` · `#392A4F` · `#37274D` · `#352A3F` |
| Alerte | `#CC0029` | `#FF8A9B` |

Sur le ciel et la nuit, l'encre est la même dans les deux thèmes : ivoire `#FBEFE3`, lavande `#E4D6F4` (ciel) et `#C3ABE0` (nuit). Traits : champ, case, bouton radio à 50 % de l'encre (3:1 au moins) ; bouton « contour », heure, jour libre à 32 % (ivoire à 40 % en sombre). Plus d'orange ni de vert menthe.

**Illustrations des pages** (hors blog) — gamme chaude et voilée, de l'ivoire au violet nuit :
`#FDEEE1` · `#FBE2D5` · `#E9B9BB` · `#C98FA5` · `#9A688E` · `#634575` · `#3C3061`.
Elles se génèrent avec l'image de référence jointe : voir `_ai_helpers/prompts-images-luminose.md`.

**Illustrations du blog** — pas de charte, par choix : le plus souvent une scène réaliste qui montre
la métaphore de l'article. L'image de référence et la gamme ci-dessus ne s'y appliquent pas.
