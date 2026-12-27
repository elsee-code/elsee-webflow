#!/usr/bin/env bash
# check-js-syntax — chaque script se parse, avant d'être collé dans Webflow.
#
# Les fichiers sont des blocs de code personnalisé Webflow : ils peuvent contenir des
# lignes <script>, <script src=…></script> ou </script>, qui ne sont pas du JavaScript.
# On retire ces lignes seules, puis `node --check` parse le reste. Une erreur de syntaxe
# collée dans Webflow casse la page en silence ; ici elle casse la PR.
#
# Usage : scripts/ci/check-js-syntax.sh. Sortie 0 si tout parse, 1 sinon.
set -euo pipefail

tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
status=0; n=0
while IFS= read -r f; do
  n=$((n + 1))
  out="$tmp/$(basename "$f")"
  sed -E '/^[[:space:]]*<\/?script[^>]*>([[:space:]]*<\/script>)?[[:space:]]*$/d' "$f" > "$out"
  if node --check "$out" 2>"$tmp/err"; then echo "✅ $f"; else echo "❌ $f"; sed "s#$out#$f#" "$tmp/err"; status=1; fi
done < <(git ls-files '*.js')
[ "$n" -gt 0 ] || { echo "✖ aucun fichier .js trouvé : le contrôle n'exerce rien"; exit 1; }

# Le code à coller dans Webflow (webflow/) : balises du dépôt bien formées, scripts en ligne
# qui se parsent, balises externes avec integrity.
node scripts/ci/check-webflow.mjs || status=1

# Ce que le formulaire des landings envoie dans `interests` (aucune adresse, 2026-11-16).
node scripts/ci/test-formulaire-lp.mjs || status=1

# Le formulaire principal envoie toujours le lead, puis redirige (2026-11-23).
node scripts/ci/test-obtenir-mon-offre.mjs || status=1

# Compte à rebours de l'accueil et carrousel de /reseau-elsee sans erreur (2026-11-23).
node scripts/ci/test-accueil-et-carrousel.mjs || status=1

# Le panneau des métiers de /devenir-therapeute-elsee reste dans l'écran sur téléphone (2026-12-01).
node scripts/ci/test-devenir-therapeute.mjs || status=1
node scripts/ci/test-menu-therapeute.mjs || status=1

# La suppression de compte n'envoie que l'adresse, à la bonne fonction, et ne dit jamais si un
# compte existe (2026-12-27).
node scripts/ci/test-suppression-compte.mjs || status=1

# PostHog ne démarre ni sur /reset-password (D91) ni sur /supprimer-mon-compte (D148).
node scripts/ci/test-posthog-pages-exclues.mjs || status=1
node scripts/ci/test-consentement-pages-sans-traceur.mjs || status=1
exit "$status"
