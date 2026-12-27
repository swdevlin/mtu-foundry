#!/usr/bin/env bash
# Install the module into a local Foundry for testing, talking to a local MTU server instead of the live site.
#
#   ./deploy-dev.sh                          this checkout, with MTU at http://localhost:3000
#   ./deploy-dev.sh http://localhost:3100    this checkout, with MTU at another address
#   ./deploy-dev.sh --live                   this checkout, with the live MTU site
#   ./deploy-dev.sh --live main              the committed version of a branch or tag, with the live MTU site
#
# Only the installed copy is changed to use the local address. Foundry's Data folder is found on the Windows drive from
# WSL, or set FOUNDRY_DATA.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

id=my-traveller-universe
live=https://mytravelleruniverse.net
parts=(module.json assets/icons lang scripts styles templates)

mtu=${1:-http://localhost:3000}
ref=
if [[ $mtu == --live ]]; then
  mtu=$live
  ref=${2:-}
fi
mtu=${mtu%/}
if [[ ! $mtu =~ ^https?://[A-Za-z0-9.-]+(:[0-9]+)?$ ]]; then
  echo "Not a server address: $mtu" >&2
  exit 1
fi

if [[ -z ${FOUNDRY_DATA:-} ]]; then
  shopt -s nullglob
  found=(/mnt/c/Users/*/AppData/Local/FoundryVTT/Data)
  if [[ ${#found[@]} -ne 1 ]]; then
    echo "Found ${#found[@]} Foundry Data folders. Set FOUNDRY_DATA to the one to use." >&2
    exit 1
  fi
  FOUNDRY_DATA=${found[0]}
fi
if [[ ! -d $FOUNDRY_DATA/modules ]]; then
  echo "No modules folder in $FOUNDRY_DATA" >&2
  exit 1
fi

staging=$(mktemp -d)
trap 'rm -rf "$staging"' EXIT
if [[ -n $ref ]]; then
  # An older version may not have all of the parts.
  mapfile -t present < <(for part in "${parts[@]}"; do git cat-file -e "$ref:$part" 2>/dev/null && echo "$part"; done)
  git archive "$ref" "${present[@]}" | tar -x -C "$staging"
else
  cp -r --parents "${parts[@]}" "$staging"
fi

if [[ $mtu != "$live" ]]; then
  sed -i "s#$live#$mtu#g" "$staging"/scripts/*.js
fi

dest=$FOUNDRY_DATA/modules/$id
mkdir -p "$dest"
rsync -rt --delete "$staging"/ "$dest"/
echo "Installed ${ref:-this checkout} in $dest, using $mtu"
