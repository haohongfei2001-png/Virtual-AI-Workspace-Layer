#!/bin/zsh
# Use a separate, non-activating process for the fixed local synthetic benchmark.
# A remote shell's process group can be throttled. No display or power changes.
set -eu
[[ $OSTYPE == darwin* ]] || { print -u2 'On other platforms use node tools/check-product.mjs --measure-return'; exit 2; }
cd "${0:A:h:h}"
if (( $# )) && [[ $# != 2 || $1 != --output || -z $2 ]]; then
 print -u2 'Usage: zsh tools/check-product-mac.zsh [--output NEW_DIRECTORY]'
 exit 2
fi
node=$(command -v node)
[[ -x "$node" ]] || exit 1
tmp=$(mktemp -d "${TMPDIR:-/tmp}/vaiwl-check-app.XXXXXXXX")
app="$tmp/VAIWLCheck.app"
runner="$app/Contents/MacOS/Check"
cleanup(){
 rm -f -- "$runner" "$app/Contents/Info.plist" "$tmp/exit" "$tmp/log"
 rmdir "$app/Contents/MacOS" "$app/Contents" "$app" "$tmp" 2>/dev/null || true
}
trap cleanup EXIT
mkdir -p "$app/Contents/MacOS"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Check</string>
<key>CFBundleIdentifier</key><string>local.vaiwl.isolatedcheck</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSUIElement</key><true/>
</dict></plist>
PLIST
{
 print -r -- '#!/bin/zsh'
 printf 'cd %q || exit 1\nrun=%q\n' "$PWD" "$tmp"
 printf 'export PATH=%q:/usr/bin:/bin:/usr/sbin:/sbin\n' "${node:h}"
 [[ -z ${FREE_CHROME_EXECUTABLE:-} ]] || printf 'export FREE_CHROME_EXECUTABLE=%q\n' "$FREE_CHROME_EXECUTABLE"
 print -r -- 'export VAIWL_TIMING_ENV=mac-local-app'
 print -r -- 'exec >"$run/log" 2>&1'
 print -r -- "trap 'echo \$? > \"\$run/exit\"' EXIT"
 printf '/usr/bin/caffeinate -i %q tools/check-product.mjs --measure-return' "$node"
 if (( $# )); then printf ' --output %q' "$2"; fi
 printf '\n'
} > "$runner"
chmod 700 "$runner"
open -gnW "$app"
[[ ! -f "$tmp/log" ]] || cat "$tmp/log"
[[ -s "$tmp/exit" ]] || { print -u2 'Incomplete local app run'; exit 1; }
exit "$(cat "$tmp/exit")"
