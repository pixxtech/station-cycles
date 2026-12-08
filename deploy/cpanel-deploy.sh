#!/bin/bash
# Called by .cpanel.yml from the root of the cPanel Git clone.
# Which site is deployed depends on the CHECKED-OUT BRANCH of the clone:
#   - branch "production" deploys the production site: frontend/dist-production ->
#     /home/leabridg/stationbicycles.co.uk and the API code -> /home/leabridg/station-api-app.
#     $HOME/station-production-deploy.conf, if it exists, may override FRONTEND_PATH and BACKEND_PATH.
#   - any other branch deploys staging (new.stationbicycles.co.uk + /home/leabridg/staging-api-app).
# A clone whose folder name contains "production" refuses any branch but "production".
# api.stationbicycles.co.uk (/home/leabridg/api.stationbicycles.co.uk) is never deployed to by this script;
# the production API app is pointed at station-api-app only in the approved replacement step.
set -euo pipefail

REPO_DIR="$(pwd)"
BRANCH="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)"
if [ "$BRANCH" = production ]; then TARGET=production; else TARGET=staging; fi
case "$(basename "$REPO_DIR")" in
  *production*) [ "$TARGET" = production ] || { echo "Production clone on branch $BRANCH: nothing deployed." >&2; exit 1; } ;;
esac

if [ "$TARGET" = production ]; then
  FRONTEND_PATH=/home/leabridg/stationbicycles.co.uk
  BACKEND_PATH=/home/leabridg/station-api-app
  CONF="$HOME/station-production-deploy.conf"
  # shellcheck disable=SC1090
  if [ -f "$CONF" ]; then . "$CONF"; fi
  case "$FRONTEND_PATH$BACKEND_PATH" in
    *new.stationbicycles*|*staging-api*|*/api.stationbicycles.co.uk*) echo "Production paths point at staging or the current API: refusing." >&2; exit 1 ;;
  esac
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

echo "Deploying $TARGET (branch $BRANCH): frontend -> $FRONTEND_PATH, API -> $BACKEND_PATH"
/bin/mkdir -p "$BACKEND_PATH/tmp"
/bin/cp -rf backend/loader.cjs backend/package.json backend/package-lock.json backend/src "$BACKEND_PATH/"
/bin/cp -rf "$DIST"/* "$FRONTEND_PATH/"
/bin/cp -f "$DIST/.htaccess" "$FRONTEND_PATH/"

# Remove shop pages (cat_N / prod_N / info_N .html) left from an earlier build. Without this a product
# the shop has deleted keeps answering 200 with its old page instead of 404. Only files with exactly
# that generated name pattern are touched, and only when the new build does not contain them.
# (A plain temp file, not "< <(...)": cPanel's deploy shell has no /dev/fd.)
PRUNED=0
LIST="$(/bin/mktemp)"
find "$FRONTEND_PATH" -type f -regextype posix-extended -regex '.*/(cat|prod|info)_[0-9]+\.html' -print0 > "$LIST"
while IFS= read -r -d '' f; do
  rel="${f#"$FRONTEND_PATH"/}"
  if [ ! -f "$DIST/$rel" ]; then /bin/rm -f -- "$f"; PRUNED=$((PRUNED + 1)); fi
done < "$LIST"
/bin/rm -f "$LIST"
echo "Removed $PRUNED stale shop pages from earlier builds."
/bin/touch "$BACKEND_PATH/tmp/restart.txt"
echo "Done."
