#!/bin/sh
# Is the site at $1 serving the demo that was just built in frontend/dist-demo? Retries for about a minute.
set -eu
bundle() { grep -oE '/assets/index-[^"]+\.js' | head -n 1; }
expected=$(bundle < frontend/dist-demo/index.html)
[ -n "$expected" ] || { echo "No demo build in frontend/dist-demo"; exit 1; }
live=""
for i in $(seq "${TRIES:-12}"); do
  [ "$i" = 1 ] || sleep 5
  live=$(curl -fsS -m 10 "$1/?check=$i" | bundle) || live=""
  if [ "$live" = "$expected" ]; then echo "Live: $1 ($live)"; exit 0; fi
done
echo "The site serves '${live:-nothing}', expected '$expected'"
exit 1
