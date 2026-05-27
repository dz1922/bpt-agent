#!/usr/bin/env bash
# Install bpt-agent as a systemd --user service.
# Run from the bpt-agent repo root:  bash deploy/install.sh
set -euo pipefail

repo_dir="$(cd "$(dirname "$0")/.." && pwd)"
unit_src="$repo_dir/deploy/bpt-agent.service"
unit_dst="$HOME/.config/systemd/user/bpt-agent.service"

echo "Repo:        $repo_dir"
echo "Unit src:    $unit_src"
echo "Unit dst:    $unit_dst"

if [ ! -f "$unit_src" ]; then
  echo "missing $unit_src" >&2
  exit 1
fi

# Ensure deploy target matches the repo we're installing from
if [ "$repo_dir" != "$HOME/bpt-agent" ]; then
  echo
  echo "NOTE: this repo is at $repo_dir, not \$HOME/bpt-agent."
  echo "      The unit hard-codes WorkingDirectory=%h/bpt-agent."
  echo "      Either move the repo to ~/bpt-agent or edit the unit."
fi

mkdir -p "$(dirname "$unit_dst")"
cp "$unit_src" "$unit_dst"

# Make sure logs + state dirs exist so systemd append:/... works
mkdir -p "$HOME/bpt-agent/runs" "$HOME/bpt-agent/state"

# Enable + start
systemctl --user daemon-reload
systemctl --user enable --now bpt-agent

# Linger lets the user-level service keep running after logout. Required if
# you do not stay logged in on this host.
if command -v loginctl >/dev/null; then
  echo
  echo "To keep bpt-agent running across logout, run as root once:"
  echo "  sudo loginctl enable-linger $USER"
fi

echo
echo "Installed. Useful commands:"
echo "  systemctl --user status bpt-agent"
echo "  journalctl --user -u bpt-agent -f"
echo "  systemctl --user restart bpt-agent"
echo "  curl -s http://127.0.0.1:7777/health"
