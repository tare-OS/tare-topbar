#!/usr/bin/env bash
# Tare Dock in Panel mode puts the top bar's contents in the dock and takes the bar off the
# screen. The hide part and the see-through part wait meanwhile, and start again when the dock
# gives the bar back.
#
# Needs Tare Dock, which "make try" takes from your home folder:
#   TRY_INSTALL=~/.local/share/gnome-shell/extensions/tare-dock@tare-os tools/try.sh tools/try/dock.sh
# Without it, one installed for all users is used; with neither there is nothing to check.
set -euo pipefail
# shellcheck source=tools/try/lib.sh
source "$(dirname "$0")/lib.sh"
DOCK=tare-dock@tare-os
DOCK_PATH=$(shell_eval "Main.extensionManager.lookup('$DOCK')?.path ?? ''")
DOCK_SCHEMAS=${DOCK_PATH//\"/}/schemas
RUNNING="[...$EXTENSION.stateObj._running].sort().join(' ')"
BAR='Main.layoutManager.panelBox'
CORNER='Main.layoutManager.hotCorners[0]._verticalBarrier !== null'
ALL='"bluetooth hide transparency tray"'
WAITING='"bluetooth tray"'

if [[ $DOCK_PATH == '""' ]]; then
	echo "     skipped: Tare Dock is not installed"
	exit 0
fi
dock_set() {
	gsettings --schemadir "$DOCK_SCHEMAS" set org.gnome.shell.extensions.tare-dock "$1" "$2"
	sleep 2
}
turn_on() {
	gsettings set org.gnome.shell enabled-extensions "$1"
	sleep 2
}

# The overview shows and hides the bar, and the hide part then sizes the hot corner.
visit_overview() {
	shell_do 'Main.overview.show()'
	sleep 1
	shell_do 'Main.overview.hide()'
	sleep 1
}

height=$(shell_eval "$BAR.height")
# Older versions of the dock lose the hot corner in Panel mode by themselves.
turn_on "['$DOCK']"
dock_set hybrid-panel-mode true
visit_overview
corner_of_dock=$(shell_eval "$CORNER")
dock_set hybrid-panel-mode false
turn_on "['$UUID', '$DOCK']"
expect "Tare Dock is running" "$(shell_eval "Main.extensionManager.lookup('$DOCK')?.state")" 1
expect "parts with the dock as a dock" "$(shell_eval "$RUNNING")" "$ALL"

shell_do "global._starts = 0; const hide = $(part hide); const enable = hide.enable; hide.enable = function () { global._starts++; enable.call(this); }"
dock_set hybrid-panel-mode true
expect "bar height in Panel mode" "$(shell_eval "$BAR.height")" 0
expect "parts in Panel mode" "$(shell_eval "$RUNNING")" "$WAITING"
expect "look left on the bar" "$(shell_eval "Main.panel.has_style_class_name('tare-topbar-see-through')")" false
visit_overview
expect "hot corner in Panel mode is as the dock alone has it" "$(shell_eval "$CORNER")" "$corner_of_dock"
dock_set dock-position "'LEFT'"
dock_set dock-position "'BOTTOM'"
ext_set hide-enabled false
ext_set hide-enabled true
sleep 1
expect "parts after the dock moved and the hide switch was used" "$(shell_eval "$RUNNING")" "$WAITING"
expect "times the hide part started in Panel mode" "$(shell_eval 'global._starts')" 0

dock_set hybrid-panel-mode false
expect "parts after Panel mode" "$(shell_eval "$RUNNING")" "$ALL"
expect "bar height after Panel mode" "$(shell_eval "$BAR.height")" "$height"
expect "bar hides again after Panel mode" "$(shell_eval "Math.round($BAR.y)")" "-$height"
shell_do 'Main.overview.show()'
sleep 1
expect "bar shows in the overview" "$(shell_eval "Math.round($BAR.y)")" 0
shell_do 'Main.overview.hide()'
sleep 1

dock_set hybrid-panel-mode true
expect "parts in Panel mode again" "$(shell_eval "$RUNNING")" "$WAITING"
turn_on "['$UUID']"
expect "parts after the dock was turned off in Panel mode" "$(shell_eval "$RUNNING")" "$ALL"
expect "bar hides after the dock was turned off" "$(shell_eval "Math.round($BAR.y)")" "-$height"
turn_on "['$DOCK']"
turn_on "['$DOCK', '$UUID']"
expect "parts when Tare Topbar starts in Panel mode" "$(shell_eval "$RUNNING")" "$WAITING"
finish
