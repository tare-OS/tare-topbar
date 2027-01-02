// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Tare Topbar. Copyright (C) 2026 Miguel Mariz.

// Counts how often an icon theme is given its folders. global._searchPathsSet(): the count.
(() => {
    const proto = imports.gi.St.IconTheme.prototype;
    const set = proto.set_search_path;
    let times = 0;
    proto.set_search_path = function (...args) {
        times++;
        return set.apply(this, args);
    };
    global._searchPathsSet = () => times;
})();
0
