#!/usr/bin/env bash
# Test manuel du cycle de vie stdin du REPL, sur un vrai pseudo-terminal.
#
# Pourquoi ce script : les bugs de cette zone (touches avalées, mort silencieuse
# en exit 0, wizard qui ne rend jamais la main) ne se voient QUE sur un vrai tty
# en raw mode. Les tests vitest couvrent la logique ; ceux-ci couvrent le tty.
#
#   cd cli-admin && ./test/pty/check.sh
#
# Chaque scénario doit finir par [[EXIT 0]]. Un [[WATCHDOG]] ou un
# « Detected unsettled top-level await » = régression.
set -uo pipefail
cd "$(dirname "$0")/../.."

TSX="../node_modules/.bin/tsx"
HARNESS="test/pty/session.mts"
ESC=$'\033'
CTRL_C=$'\003'

# `script` donne un pty au process ; sa syntaxe diffère entre BSD (macOS) et util-linux.
run_in_pty() {
  if script -q /dev/null true >/dev/null 2>&1; then
    script -q /dev/null "$TSX" --tsconfig tsconfig.json "$HARNESS"
  else
    script -qec "$TSX --tsconfig tsconfig.json $HARNESS" /dev/null
  fi
}

scenario() {
  local name="$1" keys="$2"
  echo "───── $name"
  eval "$keys" | run_in_pty 2>&1 | tr -d '\r' | sed 's/\x1b\[[0-9;?]*[a-zA-Z]//g' | tr -d '\n' | tail -c 400
  echo
}

scenario "help puis Ctrl+C au prompt (attendu : aide, bye., EXIT 0)" \
  "sleep 2; printf 'help\n'; sleep 1; printf '$CTRL_C'; sleep 2"

scenario "wizard : flèches + Esc, puis commande, puis exit (attendu : Wizard annulé., aide, bye., EXIT 0)" \
  "sleep 2; printf 'deploy\n'; sleep 2.5; printf '$ESC[B'; sleep 0.6; printf '$ESC'; sleep 1.5; printf 'help\n'; sleep 1.5; printf 'exit\n'; sleep 3"

scenario "wizard : Ctrl+C dedans (attendu : Wizard interrompu (Ctrl+C)., prompt rendu, EXIT 0)" \
  "sleep 2; printf 'deploy\n'; sleep 2.5; printf '$CTRL_C'; sleep 1.5; printf 'help\n'; sleep 1.5; printf 'exit\n'; sleep 3"

scenario "deux wizards d'affilée (attendu : flèches encore vivantes au 2e, EXIT 0)" \
  "sleep 2; printf 'deploy\n'; sleep 2.5; printf '$CTRL_C'; sleep 1.5; printf 'deploy\n'; sleep 2.5; printf '$ESC[B'; sleep 0.6; printf '$ESC'; sleep 1.5; printf '$CTRL_C'; sleep 3"
