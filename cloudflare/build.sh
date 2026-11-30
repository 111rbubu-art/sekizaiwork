#!/bin/bash
# Cloudflare Pages の ビルド（ビルドの コマンド：bash cloudflare/build.sh／出力：_cf）
# アプリは /sekizaiwork/ の 下で 動く 前提（GitHub Pages と 同じ 住所の 形）なので、
# 中身を _cf/sekizaiwork/ に 写し、/ は /sekizaiwork/ へ 送る。
# 写さない：PHP（さくら用）・拓本AI サーバー・引継ぎの .md・Git の ファイル
set -e
cd "$(dirname "$0")/.."
rm -rf _cf
mkdir -p _cf/sekizaiwork
tar -cf - \
  --exclude=./_cf --exclude=./.git --exclude=./.github --exclude=./.claude \
  --exclude=./takuhon-ai --exclude=./agent-skills --exclude=./gaichu-portal --exclude=./cloudflare \
  --exclude='*.php' --exclude='*.md' --exclude=./kakunin-portal/data \
  --exclude=./netlify.toml --exclude=./.deploy-trigger --exclude=./.nojekyll \
  --exclude='.htaccess' --exclude='.user.ini' --exclude='.gitignore' \
  . | tar -xf - -C _cf/sekizaiwork
cp cloudflare/_redirects cloudflare/_headers _cf/
echo "files: $(find _cf -type f | wc -l)  size: $(du -sh _cf | cut -f1)"
