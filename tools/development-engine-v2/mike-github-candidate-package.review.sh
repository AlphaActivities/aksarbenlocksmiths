#!/usr/bin/env bash
# Review-only actual package rehearsal. No credential, deploy, upload or public artifact.
set -euo pipefail
test "${MIKE_INACTIVE_PACKAGE_REVIEW:-}" = yes
test "${GITHUB_ACTIONS:-}" = true
for k in CLOUDFLARE_API_TOKEN CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL CF_API_TOKEN CF_API_KEY ACTIONS_ID_TOKEN_REQUEST_TOKEN ACTIONS_ID_TOKEN_REQUEST_URL; do
  test -z "${!k:-}" || { echo 'FAIL: credentialed context not allowed'; exit 1; }
done
base=5881856e33b53e849c36d0ba1b9c598ed49f4388
candidate=d39a24009d420f00e1d9bc6b0715f4a326a32069
root="$(pwd)"
temp="$(mktemp -d)"; chmod 700 "$temp"
cleanup(){
  git worktree remove -f "$temp/before" >/dev/null 2>&1 || true
  git worktree remove -f "$temp/after" >/dev/null 2>&1 || true
  rm -rf "$temp"
}
trap cleanup EXIT
git fetch --no-tags --depth=1 origin "$base" "$candidate" >/dev/null 2>&1
test "$(git diff --name-only "$base" "$candidate")" = src/admin/admin.css
# Build both from their independently pinned Git trees with the existing staging pipeline.
for phase in before after; do
  if [[ "$phase" == before ]]; then commit="$base"; expected=e4b40f1e682ff58a1e8e56934fe84f78bb48739491c042910b9f38604fb12ec7; else commit="$candidate"; expected=d69b755fccd305fc68ecef27457aebf7e217dfd412b950ef2f1fc33eeecad8d9; fi
  git worktree add --detach "$temp/$phase" "$commit" >/dev/null 2>&1
  test "$(git -C "$temp/$phase" rev-parse HEAD)" = "$commit"
  cd "$temp/$phase"
  printf '%s  src/admin/admin.css\n' "$expected" | sha256sum -c - >/dev/null
  cd preview/cloudflare
  # Existing pinned Wrangler and Vite dependencies; no lifecycle install scripts.
  export npm_config_ignore_scripts=true npm_config_audit=false npm_config_fund=false WRANGLER_SEND_METRICS=false
  npm ci --ignore-scripts --no-audit --no-fund > "$temp/$phase-install.log" 2>&1 || { echo "FAIL: $phase dependency installation"; exit 1; }
  npm run build > "$temp/$phase-build.log" 2>&1 || { echo "FAIL: $phase exact staging build"; exit 1; }
  test "$(node -p 'require("./node_modules/wrangler/package.json").version')" = 4.168.0
  node -e 'const c=require("./wrangler.json"); if(c.name!=="aksarben-admin-review"||c.main!=="gateway.mjs"||c.routes||c.route||c.env||c.keep_vars!==true||c.preview_urls!==false||c.version_metadata?.binding!=="ALPHA_VISUAL_VERSION") process.exit(1)'
  mkdir -m 700 "$temp/$phase-home" "$temp/$phase-out"
  # No inherited auth or account environment. Dry run is mandatory, no real upload.
  env -i HOME="$temp/$phase-home" PATH="$PATH" CI=true WRANGLER_SEND_METRICS=false "$PWD/node_modules/.bin/wrangler" versions upload --help > "$temp/$phase-help.log" 2>&1
  grep -q -- '--dry-run' "$temp/$phase-help.log"; grep -q -- '--outdir' "$temp/$phase-help.log"
  env -i HOME="$temp/$phase-home" PATH="$PATH" CI=true WRANGLER_SEND_METRICS=false "$PWD/node_modules/.bin/wrangler" versions upload --dry-run --outdir "$temp/$phase-out" --config wrangler.json > "$temp/$phase-dry.log" 2>&1 || { echo "FAIL: $phase version upload dry run"; exit 1; }
  node "$root/tools/development-engine-v2/mike-github-candidate-package.review.mjs" "$phase" "$commit" "$PWD" "$temp/$phase-out" "$temp/$phase.json"
  cd "$root"
done
node "$root/tools/development-engine-v2/mike-github-candidate-package.review.mjs" compare "$temp/before.json" "$temp/after.json"
