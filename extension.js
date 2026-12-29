// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Tare Topbar. Copyright (C) 2026 Miguel Mariz.

import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { ExtensionState } from 'resource:///org/gnome/shell/misc/extensionUtils.js';

import { DOCK_UUID, HOLDING_STATES, MODULES, modulesToRun } from './src/core/Modules.js';
import { TransparencyModule } from './src/modules/TransparencyModule.js';
import { HideModule } from './src/modules/HideModule.js';
import { TrayModule } from './src/modules/TrayModule.js';
import { BluetoothModule } from './src/modules/BluetoothModule.js';

const MODULE_CLASSES = {
    transparency: TransparencyModule,
    hide: HideModule,
    tray: TrayModule,
    bluetooth: BluetoothModule,
};

export default class TareTopbarExtension extends Extension {
    constructor(metadata) {
        super(metadata);
        // Made once and kept while the shell runs: the tray remembers, between being turned
        // off and on, whether its D-Bus name is free yet.
        this._modules = new Map();
        this._running = new Set();
        this._settings = null;
        this._barReturnedId = 0;
    }

    enable() {
        this._settings = this.getSettings();

        const sync = () => this._sync();
        for (const { key } of MODULES) this._settings.connectObject(`changed::${key}`, sync, this);
        // The lock screen runs only some of the parts.
        Main.sessionMode.connectObject('updated', sync, this);
        // A part stays off while the extension it replaces is on.
        Main.extensionManager.connectObject('extension-state-changed', sync, this);

        // Tare Dock in Panel mode takes the bar off the screen.
        Main.layoutManager.panelBox.connectObject('notify::translation-y', () => this._onBarMoved(), this);

        this._sync();
    }

    // This extension also runs on the lock screen ("unlock-dialog"), for one part only:
    // Bluetooth battery levels. Quick Settings is open to the user there, and stopping that
    // part on every lock would drop and remake its connections to the devices. The other
    // parts stop when the screen locks; see onLockScreen in src/core/Modules.js.
    disable() {
        this._settings.disconnectObject(this);
        Main.sessionMode.disconnectObject(this);
        Main.extensionManager.disconnectObject(this);
        Main.layoutManager.panelBox.disconnectObject(this);
        this._forgetBarReturned();

        for (const id of [...this._running].reverse()) this._stop(id);
        this._settings = null;
    }

    _activeExtensions() {
        const manager = Main.extensionManager;
        const holding = HOLDING_STATES.map(name => ExtensionState[name]);
        return manager.getUuids().filter(uuid =>
            uuid !== this.uuid && holding.includes(manager.lookup(uuid)?.state));
    }

    // The dock moves the bar away before it takes the bar's height, and gives the height back
    // before it moves the bar back. So where the bar is, and not the dock's setting, says when
    // the dock has it.
    _isBarInDock() {
        return Main.layoutManager.panelBox.translation_y !== 0 && this._activeExtensions().includes(DOCK_UUID);
    }

    // The parts that work on the bar stop at once, while it still has its height: they put it
    // back in place, and size the hot corner by it. They start later, because the dock gives
    // the bar back for a moment each time it is made again, when it changes sides for one.
    _onBarMoved() {
        this._forgetBarReturned();
        if (this._isBarInDock()) {
            this._sync();
            return;
        }
        this._barReturnedId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._barReturnedId = 0;
            this._sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    _forgetBarReturned() {
        if (this._barReturnedId) GLib.source_remove(this._barReturnedId);
        this._barReturnedId = 0;
    }

    _sync() {
        if (!this._settings) return;
        const wanted = modulesToRun({
            isOn: key => this._settings.get_boolean(key),
            isLocked: Main.sessionMode.isLocked,
            isBarInDock: this._isBarInDock(),
            activeExtensions: this._activeExtensions(),
        });

        for (const id of [...this._running].reverse())
            if (!wanted.includes(id)) this._stop(id);
        for (const id of wanted)
            if (!this._running.has(id)) this._start(id);
    }

    // One part that fails must not take the others with it.
    _start(id) {
        try {
            if (!this._modules.has(id)) this._modules.set(id, new MODULE_CLASSES[id](this));
            this._running.add(id);
            this._modules.get(id).enable();
        } catch (error) {
            console.error(`Tare Topbar: the ${id} part did not start`, error);
            this._stop(id);
        }
    }

    _stop(id) {
        this._running.delete(id);
        try {
            this._modules.get(id)?.disable();
        } catch (error) {
            console.error(`Tare Topbar: the ${id} part did not stop cleanly`, error);
        }
    }
}
