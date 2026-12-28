#!/usr/bin/env bash
# Met une branche en recette, sur https://recette.luminose.fr.
#
#   _recette/mettre-en-recette.sh <branche>           construit, montre, déploie, contrôle
#   _recette/mettre-en-recette.sh <branche> --essai   construit et montre tout, ne déploie rien
#
# Claude ou Florent le lance, depuis la VM, dans le dossier du site, quelle que soit sa
# branche (Florent, 19/12/2026 : un seul dossier, la recette en autonomie). C'est master
# qui porte la recette (le Worker, sa configuration, ces scripts) : le script commence par
# extraire `_recette/` de origin/master dans ~/.cache/luminose-recette/outil, et c'est
# cette extraction qui travaille. N'importe quelle branche poussée peut y aller.
#
#   RECETTE_SANS_CLAVIER=1   ni « oui » à taper, ni mot de passe au clavier : il se lit
#                            dans ~/.recette-mdp (ou RECETTE_MDP_FICHIER), jamais en ligne.
#
# 1. extrait l'outil de origin/master (RECETTE_OUTIL : une autre révision, pour l'essayer) ;
# 2. construit la branche telle qu'elle est sur origin, comme la production la
#    construit, avec _config.recette.yml en second (construire.sh) ; ne garde
#    que les fichiers ordinaires ;
# 3. montre ce qu'il va faire, et attend un « oui » ;
# 4. déploie avec le wrangler de la VM, sur le compte Cloudflare de Luminose
#    (~/.cf-luminose, ou RECETTE_CF) — jamais le compte par défaut ;
# 5. si le mot de passe n'est pas posé, le fait poser (`wrangler secret put`,
#    tapé au clavier) ; tant qu'il ne l'est pas, la recette répond 401 partout ;
# 6. attend que la nouvelle version réponde partout (le mot de passe qui vient
#    d'être posé met quelques secondes à se propager), puis contrôle la recette
#    (controler.sh) ; en cas d'échec, la FERME en supprimant le mot de passe ;
# 7. affiche la branche et le commit en recette.
set -euo pipefail

ici=$(cd "$(dirname "$0")" && pwd)
depot=${RECETTE_DEPOT:-$(git -C "$ici" rev-parse --show-toplevel)}
NOM=luminose-site-recette
DOMAINE=recette.luminose.fr
LIMITE_FICHIERS=20000          # le plan gratuit des Workers
LIMITE_OCTETS=$((25 * 1024 * 1024)) # par fichier

branche=${1:-}
essai=0
[[ "${2:-}" == "--essai" ]] && essai=1
if [[ -z "$branche" || "$branche" == --* ]]; then
  echo "usage : $0 <branche> [--essai]" >&2
  exit 2
fi
arreter() { echo "mettre-en-recette : $*" >&2; exit 1; }

# ─── 1. L'outil de la recette, tel que master le porte ──────────────────────
# Le dossier du site peut être sur n'importe quelle branche, avec le travail en cours
# d'une autre session : on ne s'en sert que comme dépôt git. L'outil (_recette/, la
# configuration de recette, robots.txt) vient de origin/master, extrait à part.
cd "$depot"
outil_rev=${RECETTE_OUTIL:-origin/master}
git fetch -q origin master "$branche" || arreter "la branche « $branche » est introuvable sur origin."
if [[ -z "${RECETTE_DEPUIS_OUTIL:-}" ]]; then
  cache=${RECETTE_CACHE:-$HOME/.cache/luminose-recette}
  sha=$(git rev-parse "$outil_rev")
  extrait="$cache/outil/${sha:0:12}-$(git rev-parse --short=12 origin/master)"
  if [[ ! -x "$extrait/_recette/mettre-en-recette.sh" ]]; then
    rm -rf "$extrait.tmp"; mkdir -p "$extrait.tmp"
    git archive --format=tar "$sha" _recette _config.recette.yml | tar -x -C "$extrait.tmp"
    # robots.txt : celui de la PRODUCTION, toujours (controler.sh vérifie que la production
    # sert celui-là), même quand RECETTE_OUTIL prend l'outil d'une autre branche.
    git show origin/master:robots.txt >"$extrait.tmp/robots.txt"
    mv "$extrait.tmp" "$extrait"
  fi
  # Les modules de wrangler se gardent d'une extraction à l'autre, rangés par package-lock.
  empreinte=$(sha256sum "$extrait/_recette/package-lock.json" | cut -c1-12)
  modules="$cache/modules/$empreinte"
  if [[ ! -d "$modules/node_modules" ]]; then
    rm -rf "$modules"; mkdir -p "$modules"
    cp "$extrait/_recette/package.json" "$extrait/_recette/package-lock.json" "$modules/"
    (cd "$modules" && npm ci --no-audit --no-fund >/dev/null)
  fi
  ln -sfn "$modules/node_modules" "$extrait/_recette/node_modules"
  exec env RECETTE_DEPUIS_OUTIL=1 RECETTE_DEPOT="$depot" "$extrait/_recette/mettre-en-recette.sh" "$@"
fi
commit=$(git rev-parse "origin/$branche")
court=${commit:0:7}

# ─── 2. La construction ─────────────────────────────────────────────────────
site="$ici/site"
echo "Construction de $branche ($court) pour la recette…"
"$ici/construire.sh" "$commit" "$site" --recette
fichiers=$(find "$site" -type f | wc -l | tr -d ' ')
taille=$(du -sh "$site" | cut -f1)
[[ "$fichiers" -gt 0 ]] || arreter "la construction est vide."
[[ "$fichiers" -le $LIMITE_FICHIERS ]] || arreter "$fichiers fichiers : plus que les $LIMITE_FICHIERS du plan gratuit."
gros=$(find "$site" -type f -size +"$LIMITE_OCTETS"c | head -3)
[[ -z "$gros" ]] || arreter "fichiers de plus de 25 Mio : $gros"
[[ -z "$(find "$site" ! -type f ! -type d)" ]] || arreter "la construction contient autre chose que des fichiers ordinaires."

# ─── wrangler, sur le compte de Luminose ────────────────────────────────────
cd "$ici"
[[ -d node_modules ]] || npm ci --no-audit --no-fund
wrangler() { npx --no-install wrangler "$@"; }
export WRANGLER_SEND_METRICS=false
compte=${RECETTE_CF:-$HOME/.cf-luminose}
if [[ -f "$compte" ]]; then
  # shellcheck disable=SC1090
  . "$compte"
fi

# ─── 3. Ce qui va se faire ──────────────────────────────────────────────────
cat <<EOF

  Branche      $branche
  Commit       $commit
  Construction $fichiers fichiers, $taille
  Worker       $NOM, sur https://$DOMAINE seulement (ni workers.dev, ni aperçu)
  wrangler     $(wrangler --version 2>/dev/null | tail -1)
  Compte       ${CLOUDFLARE_ACCOUNT_ID:+…${CLOUDFLARE_ACCOUNT_ID: -6}}${CLOUDFLARE_ACCOUNT_ID:-non défini}

  Commande     wrangler deploy --var RECETTE_BRANCHE:$branche --var RECETTE_COMMIT:$court
  Puis         le mot de passe s'il manque, et controler.sh

EOF

if [[ $essai -eq 1 ]]; then
  echo "Essai : la construction est dans $site ; wrangler deploy --dry-run :"
  CLOUDFLARE_CF_FETCH_ENABLED=false wrangler deploy --dry-run --outdir "$ici/.wrangler/essai" \
    --var "RECETTE_BRANCHE:$branche" --var "RECETTE_COMMIT:$court"
  echo "Essai terminé : rien n'a été déployé."
  exit 0
fi

[[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ]] || arreter "CLOUDFLARE_ACCOUNT_ID n'est pas défini ($compte) : sans lui, wrangler déploierait sur le compte par défaut."
sans_clavier=${RECETTE_SANS_CLAVIER:-0}
mdp_fichier=${RECETTE_MDP_FICHIER:-$HOME/.recette-mdp}
if [[ "$sans_clavier" == 1 ]]; then
  [[ -s "$mdp_fichier" ]] || arreter "sans clavier, le mot de passe se lit dans $mdp_fichier, absent ou vide."
else
  read -rp "Déployer en recette ? Taper « oui » : " reponse </dev/tty
  [[ "$reponse" == oui ]] || arreter "rien n'a été déployé."
fi

# ─── 4. Le déploiement ──────────────────────────────────────────────────────
wrangler deploy --var "RECETTE_BRANCHE:$branche" --var "RECETTE_COMMIT:$court"

# Dès que la nouvelle version est en ligne, toute sortie avant la fin — mot de passe qui ne se
# pose pas, contrôle ou essai qui échoue, interruption — FERME la recette : elle n'est jamais
# ouverte sans avoir été vérifiée.
fini=0
fermer() {
  [[ $fini == 1 ]] && return
  fini=1
  unset RECETTE_MOT_DE_PASSE
  echo
  echo "La recette est FERMÉE (suppression du mot de passe) : elle n'a pas été vérifiée jusqu'au bout."
  CI=true wrangler secret delete RECETTE_MOT_DE_PASSE </dev/null || true
  if wrangler secret list --format json 2>/dev/null | grep -q '"RECETTE_MOT_DE_PASSE"'; then
    echo "ATTENTION : le mot de passe est toujours là. Le supprimer à la main :" >&2
    echo "  cd $ici && npx wrangler secret delete RECETTE_MOT_DE_PASSE" >&2
  fi
}
trap fermer EXIT

# ─── 5. Le mot de passe ─────────────────────────────────────────────────────
if ! wrangler secret list --format json 2>/dev/null | grep -q '"RECETTE_MOT_DE_PASSE"'; then
  echo
  echo "Le mot de passe n'est pas posé : la recette répond 401 partout. Le poser maintenant :"
  if [[ "$sans_clavier" == 1 ]]; then
    tr -d '\n' <"$mdp_fichier" | wrangler secret put RECETTE_MOT_DE_PASSE
  else
    wrangler secret put RECETTE_MOT_DE_PASSE
  fi
fi

# ─── 6. Le contrôle ─────────────────────────────────────────────────────────
echo
if [[ "$sans_clavier" == 1 ]]; then
  RECETTE_MOT_DE_PASSE=$(tr -d '\n' <"$mdp_fichier")
else
  read -rsp "Mot de passe de la recette, pour le contrôle : " RECETTE_MOT_DE_PASSE </dev/tty
  echo
fi
export RECETTE_MOT_DE_PASSE

# Un déploiement et, plus encore, un mot de passe qui vient d'être posé mettent
# quelques secondes à gagner tous les serveurs de Cloudflare : entre-temps, certains
# répondent encore avec l'ancienne version (401 malgré le bon mot de passe). Le
# contrôle attend donc que la nouvelle version réponde seule : 10 réponses de suite
# avec le mot de passe, en 200, qui portent le commit déployé (la pastille). Deux
# minutes au plus ; au-delà, le contrôle part quand même et dira ce qui cloche.
attendre_propagation() {
  local suite=0 debut=$SECONDS corps
  echo -n "Attente que la nouvelle version réponde partout"
  while ((SECONDS - debut < 120)); do
    # Le mot de passe passe par l'entrée de curl (-K -), jamais par sa ligne de commande.
    corps=$(printf 'user = "recette:%s"\n' "$(sed 's/\\/\\\\/g; s/"/\\"/g' <<<"$RECETTE_MOT_DE_PASSE")" \
      | curl -sS -K - --max-time 10 -H 'Cache-Control: no-cache' -w '\n%{http_code}' "https://$DOMAINE/?attente=$RANDOM" 2>/dev/null || true)
    if [[ "${corps##*$'\n'}" == 200 && "$corps" == *"$court"* ]]; then
      suite=$((suite + 1))
      ((suite >= 10)) && { echo " : prête ($((SECONDS - debut)) s)."; return 0; }
    else
      suite=0
    fi
    echo -n "."
    sleep 2
  done
  echo " : pas stable après 2 minutes, le contrôle part quand même."
}
attendre_propagation

if ! "$ici/controler.sh" </dev/null; then
  echo
  echo "Le contrôle a échoué."
  exit 1
fi

# ─── 6 bis. L'essai à l'écran ───────────────────────────────────────────────
# Un vrai navigateur ouvre l'accueil et la prise de rendez-vous : la page s'affiche, sans
# erreur (Florent, 19/12/2026). L'outil vit dans le dépôt de gestion, voisin de celui-ci.
essai_ecran="$(dirname "$depot")/gestion.luminose.fr/tools/ecran/essai-apres-deploiement.mjs"
if [[ -f "$essai_ecran" ]]; then
  ok_ecran=0
  for _ in 1 2 3; do
    if node "$essai_ecran" site "https://$DOMAINE"; then ok_ecran=1; break; fi
    sleep 10
  done
  [[ $ok_ecran == 1 ]] || arreter "l'essai à l'écran échoue : à corriger avant d'annoncer quoi que ce soit."
else
  echo "Essai à l'écran sauté : $essai_ecran introuvable."
fi
unset RECETTE_MOT_DE_PASSE
fini=1

# ─── 7. Ce qui est en recette ───────────────────────────────────────────────
echo
echo "En recette sur https://$DOMAINE : $branche, $commit"
