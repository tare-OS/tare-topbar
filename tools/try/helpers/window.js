// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Tare Topbar. Copyright (C) 2026 Miguel Mariz.

import Gtk from 'gi://Gtk?version=4.0';

const app = new Gtk.Application({ application_id: 'org.tare.TryWindow' });
app.connect('activate', () => {
    const window = new Gtk.ApplicationWindow({
        application: app, title: 'tare-try-window', default_width: 400, default_height: 300,
    });
    window.present();
});
app.run([]);
