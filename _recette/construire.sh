#!/usr/bin/env bash
# Construit une version du site comme la production la construit, dans un
# dossier jetable, et n'en garde que les fichiers ordinaires.
#
#   _recette/construire.sh <révision> <sortie> [--recette]
#
# - la révision est extraite par `git archive` dans un dossier temporaire : la
#   copie de travail n'est pas touchée, et les variantes d'images que le greffon
#   image_variants_generator écrit à côté des sources restent dans le jetable ;
# - `scripts/construire.sh` s'il existe dans la révision, sinon
#   `bundle exec jekyll build`, avec JEKYLL_ENV=production et --baseurl "" comme
#   le workflow jekyll.yml ; avec --recette, _config.recette.yml vient EN SECOND
#   — celui de ce dossier, pour qu'une branche plus ancienne que la recette
#   puisse y aller aussi ;
# - les variantes d'images se gardent d'une construction à l'autre, rangées
#   sous l'empreinte de leur image source (RECETTE_CACHE_IMAGES, par défaut
#   ~/.cache/luminose-recette/images ; « aucun » pour s'en passer) ;
# - la sortie ne garde que des fichiers ordinaires : ni lien symbolique, ni
#   rien d'autre, qui pourrait faire servir un fichier hors du site.
#
# Si `bundle exec jekyll` ne marche pas tel quel dans le shell (Ruby par rbenv,
# Gemfile à part), RECETTE_ENV nomme un fichier à sourcer avant la construction.
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "usage : $0 <révision> <sortie> [--recette]" >&2
  exit 2
fi
revision=$1
sortie=$2
recette=${3:-}
ici=$(cd "$(dirname "$0")" && pwd)
depot=${RECETTE_DEPOT:-$(git -C "$ici" rev-parse --show-toplevel)}

if [[ -n "${RECETTE_ENV:-}" ]]; then
  # shellcheck disable=SC1090
  . "$RECETTE_ENV"
fi

jetable=$(mktemp -d "${TMPDIR:-/tmp}/luminose-construction.XXXXXX")
trap 'rm -rf "$jetable"' EXIT

git -C "$depot" archive --format=tar "$revision" | tar -x -C "$jetable/"
mkdir -p "$jetable/_construit"

options=(--baseurl "" --destination "$jetable/_construit")
if [[ "$recette" == "--recette" ]]; then
  cp "$ici/../_config.recette.yml" "$jetable/_config.recette.yml"
  options+=(--config _config.yml,_config.recette.yml)
elif [[ -n "$recette" ]]; then
  echo "option inconnue : $recette" >&2
  exit 2
fi

# ─── Les variantes d'images, gardées d'une construction à l'autre ───────────
# Le greffon image_variants_generator refait sinon, à chaque fois, toutes les
# variantes (une minute environ). Elles se rangent sous l'empreinte git de leur
# image source (ses octets) et sous celle de ce qui les fabrique (le greffon,
# sa configuration, ImageMagick) : une image changée, même sous le même nom, ou
# un greffon changé, et la variante est refaite. Une variante reprise est datée
# de maintenant : le greffon la juge à jour ; une variante qui manque, il la
# fait. RECETTE_CACHE_IMAGES nomme le dossier ; « aucun » s'en passe.
cache_images=${RECETTE_CACHE_IMAGES:-${XDG_CACHE_HOME:-$HOME/.cache}/luminose-recette/images}
[[ "$cache_images" == aucun ]] && cache_images=""
sources_2x() { # empreinte<TAB>chemin de chaque image source @2x de la révision
  git -C "$depot" ls-tree -r "$revision" -- images/ | grep -iE '@2x\.(jpe?g|png)$' | awk -F'\t' '{ split($1, a, " "); print a[3] "\t" $2 }'
}
if [[ -n "$cache_images" ]]; then
  version=$( {
    cat "$jetable/_plugins/image_variants_generator.rb" 2>/dev/null
    sed -n '/^image_variants:/,/^[^[:space:]#]/p' "$jetable/_config.yml"
    (magick -version 2>/dev/null || convert -version 2>/dev/null) | head -1
  } | sha256sum | cut -c1-16)
  # Les variantes d'une autre version ne serviront plus.
  if [[ -d "$cache_images" ]]; then
    find "$cache_images" -mindepth 1 -maxdepth 1 ! -name "$version" -exec rm -rf {} +
  fi
  cache_images="$cache_images/$version"
  mkdir -p "$cache_images"
  reprises=0
  while IFS=$'\t' read -r empreinte chemin; do
    [[ -d "$cache_images/$empreinte" ]] || continue
    dossier=$(dirname "$jetable/$chemin")
    nom=$(basename "$chemin"); base=${nom%@2x.*}
    for variante in "$cache_images/$empreinte"/v*; do
      [[ -f "$variante" ]] || continue
      cible="$dossier/$base$(basename "$variante" | cut -c2-)"
      cp "$variante" "$cible" && touch "$cible"
      reprises=$((reprises + 1))
    done
  done < <(sources_2x)
  echo "construire : $reprises variante(s) d'images reprise(s) de $cache_images" >&2
fi

(
  cd "$jetable"
  export JEKYLL_ENV=production
  if [[ -x scripts/construire.sh ]]; then
    scripts/construire.sh "${options[@]}"
  else
    bundle exec jekyll build "${options[@]}"
  fi
) >&2

# Les variantes neuves rejoignent le cache, une image source à la fois, d'un
# seul geste (mv) : une construction interrompue n'y laisse rien de partiel.
if [[ -n "$cache_images" ]]; then
  gardees=0
  while IFS=$'\t' read -r empreinte chemin; do
    [[ -d "$cache_images/$empreinte" ]] && continue
    dossier=$(dirname "$jetable/$chemin")
    nom=$(basename "$chemin"); base=${nom%@2x.*}; ext=${nom##*.}
    provisoire=$(mktemp -d "$cache_images/.en-cours.XXXXXX")
    for variante in "$dossier/$base"-*w.* "$dossier/$base@2x.webp"; do
      [[ -f "$variante" ]] || continue
      suffixe=${variante#"$dossier/$base"}
      # « -400w.jpg », « -400w.webp », « @2x.webp » : pas « -bis-400w.jpg », d'une autre image.
      [[ "$suffixe" == @2x.webp || "$suffixe" =~ ^-[0-9]+w\.(webp|$ext)$ ]] || continue
      cp "$variante" "$provisoire/v$suffixe"
    done
    if [[ -n "$(ls -A "$provisoire")" ]]; then
      mv "$provisoire" "$cache_images/$empreinte" 2>/dev/null || rm -rf "$provisoire"
      gardees=$((gardees + 1))
    else
      rmdir "$provisoire"
    fi
  done < <(sources_2x)
  if [[ $gardees -gt 0 ]]; then echo "construire : variantes de $gardees image(s) gardées pour la prochaine fois" >&2; fi
fi

rm -rf "$sortie"
mkdir -p "$sortie"
# Les fichiers ordinaires seulement, chemins conservés.
(cd "$jetable/_construit" && find . -type f -print0 | tar --null -cf - -T -) | tar -x -C "$sortie"
autres=$(cd "$jetable/_construit" && find . ! -type f ! -type d | wc -l)
if [[ "$autres" -gt 0 ]]; then
  echo "construire : $autres élément(s) qui ne sont pas des fichiers ordinaires écartés" >&2
fi
