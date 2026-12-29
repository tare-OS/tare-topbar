#!/usr/bin/env bash
# The top bar, the hover menu and Quick Settings say when a device charges. BlueZ only knows the level, so
# whether a device charges comes from UPower: here a stand-in on this session's own bus.
#
# Needs a shell built with Bluetooth. The mouse is made up; no real device is touched.
set -euo pipefail
# shellcheck source=tools/try/lib.sh
source "$(dirname "$0")/lib.sh"

# The bar stays, for the picture.
ext_set hide-enabled false
gjs -m "$HERE/helpers/upower-service.js" &
upower=$!
sleep 1
in_shell charging.js
sleep 4
expect "charging in the bar, the hover menu and Quick Settings" "$(shell_eval 'global._charging')" \
	'"{\"charging\":\"true/charging/battery-level-70-charging-symbolic/true\",\"unplugged\":\"false/not-reported/battery-level-70-symbolic/false\",\"pluggedIn\":\"true/charging/battery-level-70-charging-symbolic/true\",\"gone\":\"false/not-reported/battery-level-70-symbolic/false\",\"back\":\"true/charging/battery-level-70-charging-symbolic/true\",\"full\":\"true/charging/battery-level-100-charged-symbolic/true\",\"otherDevice\":false,\"upowerSameLevel\":\"true/charging\",\"eachBattery\":\"false/true\"}"'
shell_shot "$TRY_OUT/charging.png"
shell_do 'global._chargingMouse._onHoverMenu._menu.open(false)'
sleep 1
shell_shot "$TRY_OUT/charging-hover.png"
shell_do 'global._chargingMouse._onHoverMenu._menu.close(false)'
shell_do 'Main.panel.statusArea.quickSettings.menu.open(false); global._chargingMouse.toggle._bluetoothToggle.menu.open(false)'
sleep 1
shell_shot "$TRY_OUT/charging-quick-settings.png"
shell_do 'Main.panel.statusArea.quickSettings.menu.close(false)'
kill "$upower"
wait "$upower" 2>/dev/null || true
sleep 1
expect "charging once UPower is gone" "$(shell_eval 'global._chargingMouse.charging')" false
shell_do 'global._chargingRefs = [global._chargingMouse, global._chargingMonitor].map(o => { o.destroy(); return new WeakRef(o); }); delete global._chargingMouse; delete global._chargingMonitor'
collect
expect "devices that charged still in memory" "$(shell_eval 'global._chargingRefs.filter(r => r.deref()).length')" 0
finish
