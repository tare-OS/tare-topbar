// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Tare Topbar. Copyright (C) 2026 Miguel Mariz.

// A stand-in for UPower, on the session bus: one mouse that charges, and a Test interface to
// set its state, to take it away and to bring it back.
//   gjs -m upower-service.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const ROOT = '/org/freedesktop/UPower';
const MOUSE = `${ROOT}/devices/battery_tare_test`;
const DEVICE = 'org.freedesktop.UPower.Device';
const info = Gio.DBusNodeInfo.new_for_xml(`
<node>
  <interface name="org.freedesktop.UPower">
    <method name="EnumerateDevices"><arg type="ao" direction="out"/></method>
    <signal name="DeviceAdded"><arg type="o"/></signal>
    <signal name="DeviceRemoved"><arg type="o"/></signal>
  </interface>
  <interface name="org.freedesktop.UPower.Test">
    <method name="SetState"><arg type="u" direction="in"/></method>
    <method name="Remove"/>
    <method name="Add"/>
  </interface>
  <interface name="${DEVICE}">
    <property name="Serial" type="s" access="read"/>
    <property name="State" type="u" access="read"/>
  </interface>
</node>`);
let state = 1;
let present = true;

Gio.bus_own_name(Gio.BusType.SESSION, 'org.freedesktop.UPower', Gio.BusNameOwnerFlags.NONE, connection => {
    const announce = signal => connection.emit_signal(null, ROOT, 'org.freedesktop.UPower', signal,
        new GLib.Variant('(o)', [MOUSE]));
    const call = (c, sender, path, iface, method, params, invocation) => {
        if (method === 'EnumerateDevices') {
            invocation.return_value(new GLib.Variant('(ao)', [present ? [MOUSE] : []]));
            return;
        }
        if (method === 'SetState') {
            [state] = params.deep_unpack();
            connection.emit_signal(null, MOUSE, 'org.freedesktop.DBus.Properties', 'PropertiesChanged',
                new GLib.Variant('(sa{sv}as)', [DEVICE, { State: new GLib.Variant('u', state) }, []]));
        } else {
            present = method === 'Add';
            announce(present ? 'DeviceAdded' : 'DeviceRemoved');
        }
        invocation.return_value(null);
    };
    connection.register_object(ROOT, info.interfaces[0], call, null, null);
    connection.register_object(ROOT, info.interfaces[1], call, null, null);
    connection.register_object(MOUSE, info.interfaces[2], null, (c, sender, path, iface, property) =>
        property === 'Serial' ? new GLib.Variant('s', 'aa:bb:cc:dd:ee:ff') : new GLib.Variant('u', state), null);
}, null, null);

new GLib.MainLoop(null, false).run();
