#!/bin/sh
# Give the otto pages a new version number so open or cached copies reload themselves.
# Run after changing otto/index.html or otto/safn/index.html, then commit all three files.
cd "$(dirname "$0")" || exit 1
v=$(date +%Y-%m-%d.%H%M)
sed -i '' "s/^const BUILD = '[^']*'/const BUILD = '$v'/" index.html safn/index.html
printf '{"v":"%s"}\n' "$v" > version.json
echo "otto version $v"
