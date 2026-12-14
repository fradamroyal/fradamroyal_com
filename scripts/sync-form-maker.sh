#!/usr/bin/env bash
# Copy a reviewed Form Maker website build into Hugo's asset pipeline.
set -euo pipefail

if [[ $# != 1 ]]; then
    echo "Usage: $0 /path/to/form_maker" >&2
    exit 2
fi

source_dir=$(cd "$1" && pwd)
cd "$(dirname "$0")/.." # Always target the checkout that owns this script.
npm --prefix "$source_dir" run build
files=(
    app.js editor.html style.css form-maker.zip licenses.txt
    source-sans-3-latin-400-normal.woff2
    source-sans-3-latin-600-normal.woff2
    source-serif-4-latin-400-normal.woff2
)
# Check the complete build before replacing any part of the working editor.
for file in "${files[@]}"; do
    src="$source_dir/dist/website/$file"
    if [[ ! -f "$src" || ! -s "$src" ]]; then
        echo "Form Maker build is missing or has an empty $file" >&2
        exit 1
    fi
done

mkdir -p assets/form-maker
for file in "${files[@]}"; do
    src="$source_dir/dist/website/$file"
    dst="assets/form-maker/$file"
    if ! cmp -s "$src" "$dst"; then
        cp "$src" "$dst"
    fi
done
