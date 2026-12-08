#!/bin/bash
# Called by .cpanel.yml from the root of the cPanel Git clone.
# Which site is deployed depends on WHERE the clone is:
#   - a clone whose folder name contains "production" deploys the production site, and only when
#     $HOME/station-production-deploy.conf exists (it names the production folders; see
#     docs/migration-audit/deployment-instructions.md). Without that file nothing is copied.
#   - any other clone deploys staging (new.stationbicycles.co.uk + the staging API app).
# api.stationbicycles.co.uk is never deployed to by this script.
set -euo pipefail

REPO_DIR="$(pwd)"
case "$(basename "$REPO_DIR")" in
  *production*) TARGET=production ;;
  *) TARGET=staging ;;
esac

if [ "$TARGET" = production ]; then
  CONF="$HOME/station-production-deploy.conf"
  if [ ! -f "$CONF" ]; then
    echo "Production clone but $CONF is missing: nothing deployed." >&2
    exit 1
  fi
  # shellcheck disable=SC1090
  . "$CONF"   # must set FRONTEND_PATH and BACKEND_PATH
  DIST=frontend/dist-production
  EXPECT_API=https://api.stationbicycles.co.uk
  FORBID_API=staging-api.stationbicycles.co.uk
else
  FRONTEND_PATH=/home/leabridg/new.stationbicycles.co.uk
  BACKEND_PATH=/home/leabridg/staging-api-app
  DIST=frontend/dist
  EXPECT_API=https://staging-api.stationbicycles.co.uk
  FORBID_API=NONE
fi

: "${FRONTEND_PATH:?FRONTEND_PATH not set}" "${BACKEND_PATH:?BACKEND_PATH not set}"

# The API app must never sit inside a web root, or its source files would be downloadable.
case "$BACKEND_PATH" in
  */public_html*|"$FRONTEND_PATH"*) echo "BACKEND_PATH $BACKEND_PATH is inside a web root: refusing." >&2; exit 1 ;;
esac

# The built site must call the right API.
[ -f "$DIST/index.html" ] || { echo "$DIST/index.html missing: build first." >&2; exit 1; }
grep -rqs "$EXPECT_API" "$DIST/assets" || { echo "$DIST does not call $EXPECT_API: wrong build." >&2; exit 1; }
if [ "$FORBID_API" != NONE ] && grep -rqs "$FORBID_API" "$DIST/assets"; then
  echo "$DIST calls $FORBID_API: staging build cannot go to production." >&2; exit 1
fi

echo "Deploying $TARGET: frontend -> $FRONTEND_PATH, API -> $BACKEND_PATH"
/bin/mkdir -p "$BACKEND_PATH/tmp"
/bin/cp -rf backend/loader.cjs backend/package.json backend/package-lock.json backend/src "$BACKEND_PATH/"
/bin/cp -rf "$DIST"/* "$FRONTEND_PATH/"
/bin/cp -f "$DIST/.htaccess" "$FRONTEND_PATH/"

# Remove shop pages (cat_N / prod_N / info_N .html) left from an earlier build. Without this a product
# the shop has deleted keeps answering 200 with its old page instead of 404. Only files with exactly
# that generated name pattern are touched, and only when the new build does not contain them.
PRUNED=0
while IFS= read -r -d '' f; do
  rel="${f#"$FRONTEND_PATH"/}"
  if [ ! -f "$DIST/$rel" ]; then /bin/rm -f -- "$f"; PRUNED=$((PRUNED + 1)); fi
done < <(find "$FRONTEND_PATH" -type f -regextype posix-extended -regex '.*/(cat|prod|info)_[0-9]+\.html' -print0)
echo "Removed $PRUNED stale shop pages from earlier builds."
/bin/touch "$BACKEND_PATH/tmp/restart.txt"
echo "Done."
