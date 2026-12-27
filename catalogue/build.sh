#!/bin/sh
# Validates every profile and regenerates the Markdown in ../docs/profiles. Needs Pkl.
set -eu
cd "$(dirname "$0")"
mkdir -p ../docs/profiles
for f in profiles/*.pkl; do
  name=$(basename "$f" .pkl)
  pkl eval -f json "$f" > /dev/null
  pkl eval -p profile="$name" markdown.pkl -o "../docs/profiles/$name.md"
  echo "built $name"
done
