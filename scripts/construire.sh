#!/bin/sh
# La construction du site, en un seul chemin : le workflow GitHub l'appelle, et
# on peut la lancer en local. Elle fait `jekyll build`, puis allège les deux
# feuilles publiées (scripts/alleger/), puis contrôle qu'aucune classe utilisée
# n'a perdu sa règle : sinon, elle échoue, et la publication avec.
#
#   ./scripts/construire.sh [options de jekyll build]      ex. --baseurl "" -d /tmp/site
#
# Les outils de l'allègement s'installent une fois, d'eux-mêmes s'ils manquent.
# `./run.sh` reste le serveur de travail : il sert les feuilles complètes, sans retrait.
set -eu

racine=$(cd "$(dirname "$0")/.." && pwd)
cd "$racine"

# Le dossier de sortie : celui de -d / --destination s'il est donné, sinon _site.
destination="_site"
precedent=""
for argument in "$@"; do
  case "$precedent" in -d|--destination) destination="$argument" ;; esac
  case "$argument" in --destination=*) destination="${argument#--destination=}" ;; esac
  precedent="$argument"
done

# Un parcours changé se montre dans les diagrammes de Gestion : relu, ou la construction s'arrête.
node scripts/flux/relire.mjs

# Absents (une copie neuve, la construction de la recette), ils s'installent ici,
# à la version que leur package-lock.json fixe.
if [ ! -d scripts/alleger/node_modules ]; then
  npm ci --prefix scripts/alleger --no-audit --no-fund >&2 || {
    echo "Les outils de l'allègement manquent : npm ci --prefix scripts/alleger" >&2
    exit 1
  }
fi

bundle exec jekyll build "$@"
node scripts/alleger/alleger.mjs "$destination"

# La construction de production ne publie aucun stage d'essai (_evenements/essai-*, posés
# pour les essais en recette ; leur retrait : scripts/retirer-essais.sh). La recette, elle,
# les garde : sa construction passe _config.recette.yml en second (_recette/construire.sh),
# et n'est pas contrôlée ici.
case " $* " in
  *_config.recette.yml*) ;;
  *)
    if [ "${JEKYLL_ENV:-}" = "production" ]; then
      essais=$(grep -rlE 'evenements/[^"]*/essai-[^"]*\.html|value="essai-' "$destination" --include='*.html' 2>/dev/null || true)
      if [ -n "$essais" ] || ls "$destination"/evenements/*/essai-* >/dev/null 2>&1; then
        echo "Des stages d'essai sont dans la construction de production :" >&2
        { ls -1 "$destination"/evenements/*/essai-* 2>/dev/null; echo "$essais"; } | sed '/^$/d' | sed 's/^/  /' >&2
        echo "Les retirer d'abord : ./scripts/retirer-essais.sh. La publication est arrêtée." >&2
        exit 1
      fi
    fi
    ;;
esac
