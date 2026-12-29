'use strict';
// Tare Topbar: this file is not upstream's. BlueZ knows the battery level of a device but not
// whether it charges. UPower knows, for the devices whose driver tells the kernel, and gives
// the Bluetooth address of such a device as its serial number.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

const BUS = 'org.freedesktop.UPower';
const U_PATH = '/org/freedesktop/UPower';
const U_IFACE = 'org.freedesktop.UPower';
const UD_IFACE = 'org.freedesktop.UPower.Device';
const PROPS_IFACE = 'org.freedesktop.DBus.Properties';
// UPower.DeviceState.CHARGING
const STATE_CHARGING = 1;

// Whether the battery that computedBatteryLevel was taken from charges. The case (battery 3)
// only counts when the level is not that of an earbud.
export function isLevelCharging(props) {
    const level = props.computedBatteryLevel;
    if (!level)
        return false;
    const shown = [1, 2].filter(n => props[`battery${n}Level`] === level);
    if (shown.length === 0 && props.battery3Level === level)
        shown.push(3);
    return shown.some(n => props[`battery${n}Status`] === 'charging');
}

// 'changed': what isCharging() answers may have changed.
export const ChargingMonitor = GObject.registerClass({
    GTypeName: 'TareTopbarBluetooth_ChargingMonitor',
    Signals: {'changed': {}},
}, class ChargingMonitor extends GObject.Object {
    _init(connection = Gio.DBus.system) {
        super._init();
        this._connection = connection;
        this._cancellable = new Gio.Cancellable();
        this._devices = new Map();
        this._signalIds = [
            connection.signal_subscribe(BUS, PROPS_IFACE, 'PropertiesChanged', null, UD_IFACE,
                Gio.DBusSignalFlags.NONE, (_, sender, path, iface, signal, params) => {
                    const state = params.deep_unpack()[1]['State']?.unpack();
                    const device = this._devices.get(path);
                    if (device && state !== undefined && device.state !== state) {
                        device.state = state;
                        this.emit('changed');
                    }
                }),
            connection.signal_subscribe(BUS, U_IFACE, null, U_PATH, null,
                Gio.DBusSignalFlags.NONE, (_, sender, path, iface, signal, params) => {
                    if (signal === 'DeviceAdded')
                        this._addDevice(params.deep_unpack()[0]);
                    else if (signal === 'DeviceRemoved' && this._devices.delete(params.deep_unpack()[0]))
                        this.emit('changed');
                }),
        ];
        this._watchId = Gio.bus_watch_name_on_connection(connection, BUS,
            Gio.BusNameWatcherFlags.NONE,
            () => this._call(U_PATH, U_IFACE, 'EnumerateDevices', null,
                ([paths]) => paths.forEach(path => this._addDevice(path))),
            () => {
                this._devices.clear();
                this.emit('changed');
            });
    }

    // With callbacks and not with await: a change signalled right after an answer would be
    // handled before the code that waits for the answer, and get lost.
    _call(path, iface, method, args, onAnswer) {
        this._connection.call(BUS, path, iface, method, args, null, Gio.DBusCallFlags.NONE, -1,
            this._cancellable, (connection, result) => {
                let answer;
                try {
                    answer = connection.call_finish(result).deep_unpack();
                } catch {
                    // UPower or the device went away meanwhile, or destroy() ran.
                    return;
                }
                onAnswer(answer);
            });
    }

    _addDevice(path) {
        this._call(path, PROPS_IFACE, 'GetAll', new GLib.Variant('(s)', [UD_IFACE]), ([props]) => {
            const address = props['Serial']?.unpack().toLowerCase();
            if (!address)
                return;
            this._devices.set(path, {address, state: props['State']?.unpack()});
            this.emit('changed');
        });
    }

    isCharging(address) {
        const wanted = address?.toLowerCase();
        return [...this._devices.values()].some(
            device => device.address === wanted && device.state === STATE_CHARGING);
    }

    destroy() {
        this._cancellable.cancel();
        this._signalIds.forEach(id => this._connection.signal_unsubscribe(id));
        this._signalIds = [];
        if (this._watchId)
            Gio.bus_unwatch_name(this._watchId);
        this._watchId = 0;
        this._devices.clear();
    }
});
