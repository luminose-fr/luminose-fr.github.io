#!/bin/sh
# Retirer les stages d'essai avant la publication (le geste J14 de la feuille de conduite).
#
#   ./scripts/retirer-essais.sh
#
# Les six fichiers _evenements/essai-* ont servi aux essais des parcours en recette. Ce
# script les supprime de la copie de travail (git rm), puis construit le site comme la
# production le construit (JEKYLL_ENV=production, scripts/construire.sh) dans un dossier
# temporaire : la construction échoue s'il reste un stage d'essai quelque part (le contrôle
# est dans scripts/construire.sh), et ce script vérifie en plus que l'agenda n'en montre
# aucun. Il ne commite rien : relire `git status`, puis commiter.
set -eu

racine=$(cd "$(dirname "$0")/.." && pwd)
cd "$racine"

essais=$(ls _evenements/essai-* 2>/dev/null || true)
if [ -z "$essais" ]; then
  echo "Aucun fichier _evenements/essai-* : rien à retirer."
else
  echo "Retrait de :"
  echo "$essais" | sed 's/^/  /'
  # shellcheck disable=SC2086
  git rm -q -- $essais
fi

sortie=$(mktemp -d "${TMPDIR:-/tmp}/luminose-sans-essais.XXXXXX")
trap 'rm -rf "$sortie"' EXIT
echo "Construction de production dans $sortie…"
JEKYLL_ENV=production ./scripts/construire.sh --baseurl "" -d "$sortie" >/dev/null

if grep -qiE "stage d(&#39;|'|’)essai|/essai-" "$sortie/evenements.html"; then
  echo "L'agenda (evenements.html) montre encore un stage d'essai." >&2
  exit 1
fi
echo "La construction de production ne contient plus aucun stage d'essai, l'agenda non plus."
echo "Reste à commiter : git commit -m \"Stages d'essai retirés avant la publication\""
