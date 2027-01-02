/*
* Dhruva GNOME Extension
* Copyright (C) 2026 NarkAgni
*
* This program is free software: you can redistribute it and/or modify
* it under the terms of the GNU General Public License as published by
* the Free Software Foundation, either version 3 of the License, or
* any later version.
*
* This program is distributed in the hope that it will be useful,
* but WITHOUT ANY WARRANTY; without even the implied warranty of
* MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
* GNU General Public License for more details.
*
* You should have received a copy of the GNU General Public License
* along with this program. If not, see <https://www.gnu.org/licenses/>.
*/


import { test, assertEqual, assertDeepEqual, assertTrue } from './lib/assert.js';
import { isLocal, libraryName, parseImports, findViolations } from './lib/importRules.js';

const NO_RULES = { shared: [], shellFree: [] };

// In the samples below these are filled in, so that "make check" does not take a sample for an import of this file.
const DYNAMIC = 'import';
const LEGACY = 'imports.gi';

function graphOf(edges) {
    return new Map(Object.entries(edges));
}

test('parseImports reads default, named, multi-line, side-effect and re-export imports', () => {
    const source = [
        "import St from 'gi://St';",
        "import * as Main from 'resource:///org/gnome/shell/ui/main.js';",
        "import { a, b as c } from './A.js';",
        'import {',
        '    d,',
        '    e,',
        "} from '../B.js';",
        "import './C.js';",
        "export { f } from './D.js';",
        "export * from './E.js';",
    ].join('\n');
    assertDeepEqual(parseImports(source), [
        'gi://St', 'resource:///org/gnome/shell/ui/main.js', './A.js', '../B.js', './C.js', './D.js', './E.js',
    ]);
});

test('parseImports reads import() and the older way to load a library', () => {
    const source = [
        `    const page = await ${DYNAMIC}('./Dynamic.js');`,
        `const {GObject, St: Toolkit} = ${LEGACY};`,
        `if (!${LEGACY}.Meta.is_wayland_compositor())`,
    ].join('\n');
    assertDeepEqual(parseImports(source), ['./Dynamic.js', 'gi://Meta', 'gi://GObject', 'gi://St']);
});

test('parseImports ignores comments and strings that only look like imports', () => {
    const source = [
        "export const NAME = 'gi://Gtk';",
        "const text = 'import x from \"./Nope.js\"';",
        "// import y from './Commented.js';",
        `// ${DYNAMIC}('./Commented.js')`,
        ` * ${LEGACY}.Gtk`,
    ].join('\n');
    assertDeepEqual(parseImports(source), []);
});

test('libraryName and isLocal tell libraries, resources, GJS modules and files apart', () => {
    assertEqual(libraryName('gi://Gtk?version=4.0'), 'Gtk');
    assertEqual(libraryName('src/core/Modules.js'), null);
    assertTrue(isLocal('src/core/Modules.js'));
    for (const target of ['gi://Gtk', 'resource:///org/gnome/shell/ui/main.js', 'system', 'cairo'])
        assertEqual(isLocal(target), false, target);
});

test('a tree that keeps every rule has no violations', () => {
    const graph = graphOf({
        'prefs.js': ['gi://Adw', 'src/prefs/Page.js'],
        'src/prefs/Page.js': ['gi://Gtk?version=4.0', 'src/core/Modules.js', 'src/tray/preferences/page.js'],
        'src/tray/preferences/page.js': ['resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js', 'gi://Gdk'],
        'src/core/Modules.js': ['gi://GLib', 'system'],
        'extension.js': ['resource:///org/gnome/shell/extensions/extension.js', 'src/modules/Tray.js'],
        'src/modules/Tray.js': ['gi://St', 'gi://GdkPixbuf', 'src/core/Modules.js', 'src/transparency/Math.js'],
        'src/transparency/Math.js': [],
    });
    const rules = { shared: ['src/core/Modules.js'], shellFree: ['src/transparency/Math.js'] };
    assertDeepEqual(findViolations(graph, rules), []);
});

test('an import of a file that does not exist is reported, in either program', () => {
    const graph = graphOf({
        'extension.js': ['src/core/Gone.js'],
        'prefs.js': ['src/prefs/Gone.js'],
    });
    const violations = findViolations(graph, NO_RULES);
    assertEqual(violations.length, 2);
    assertTrue(violations[0].includes('extension.js') && violations[0].includes('src/core/Gone.js'));
});

test('the settings window may not load a file of the shell side', () => {
    const graph = graphOf({
        'src/prefs/Page.js': ['src/core/Thing.js'],
        'src/bluetooth/preferences/page.js': ['src/core/Thing.js'],
        'src/core/Thing.js': [],
    });
    const violations = findViolations(graph, NO_RULES);
    assertEqual(violations.length, 2);
    assertTrue(violations[0].includes('src/prefs/Page.js') && violations[0].includes('src/core/Thing.js'));
});

test('the settings window may not load a shell library', () => {
    const graph = graphOf({
        'src/prefs/Page.js': ['gi://St'],
        'src/tray/preferences/page.js': ['gi://Clutter'],
        'prefs.js': ['resource:///org/gnome/shell/ui/main.js'],
    });
    assertEqual(findViolations(graph, NO_RULES).length, 3);
});

test('the shell side may not load the settings window or its libraries', () => {
    const graph = graphOf({
        'src/prefs/Page.js': [],
        'src/core/A.js': ['gi://Gtk'],
        'src/tray/b.js': ['gi://Adw?version=1'],
        'src/modules/C.js': ['src/prefs/Page.js'],
        'extension.js': ['resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js'],
    });
    assertEqual(findViolations(graph, NO_RULES).length, 4);
});

test('a shared file may use only what both sides have', () => {
    const graph = graphOf({
        'prefs.js': ['src/core/Modules.js'],
        'src/core/Modules.js': ['gi://St', 'gi://Gtk', 'src/core/Other.js'],
        'src/core/Other.js': [],
    });
    const violations = findViolations(graph, { ...NO_RULES, shared: ['src/core/Modules.js'] });
    assertEqual(violations.length, 3);
});

test('a shared file that is gone, or that the settings window no longer loads, must leave the list', () => {
    const graph = graphOf({ 'extension.js': ['src/core/Modules.js'], 'src/core/Modules.js': [] });
    const violations = findViolations(graph, { ...NO_RULES, shared: ['src/core/Modules.js', 'src/core/Gone.js'] });
    assertEqual(violations.length, 2);
    assertTrue(violations[0].includes('src/core/Modules.js') && violations[1].includes('src/core/Gone.js'));
});

test('a shell-free file may not reach a library of either program, however far down', () => {
    const graph = graphOf({
        'src/transparency/Math.js': ['src/core/Helper.js'],
        'src/core/Helper.js': ['gi://GLib', 'src/core/Deep.js'],
        'src/core/Deep.js': ['gi://Clutter'],
    });
    const violations = findViolations(graph, { ...NO_RULES, shellFree: ['src/transparency/Math.js'] });
    assertEqual(violations.length, 1);
    assertTrue(violations[0].includes('src/transparency/Math.js -> src/core/Helper.js -> src/core/Deep.js -> gi://Clutter'));
});

test('a shell-free file that does not exist is reported', () => {
    const violations = findViolations(graphOf({}), { ...NO_RULES, shellFree: ['src/transparency/Gone.js'] });
    assertEqual(violations.length, 1);
    assertTrue(violations[0].includes('src/transparency/Gone.js'));
});
