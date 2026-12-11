import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {MprisBus} from './media/mprisBus.js';
import {PlayerMonitor} from './media/playerMonitor.js';
import {NotificationMonitor} from './notifications/notificationMonitor.js';
import {IslandView} from './ui/islandView.js';

const PREVIEW_MS = 5000;

function startPreviewTimer(onExpired) {
    const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, PREVIEW_MS, () => {
        onExpired();
        return GLib.SOURCE_REMOVE;
    });
    return () => GLib.Source.remove(id);
}

export default class ClocksideIsland extends Extension {
    enable() {
        const render = () => this._view.update(this._players.active, this._notices.preview);
        try {
            this._view = new IslandView(
                action => this._players.run(action),
                () => this._notices.activate());
            this._players = new PlayerMonitor(new MprisBus(), render, (name, method, error) => {
                console.warn('Clockside Island: playback command failed', method, error.message);
                Main.notify('Playback control unavailable',
                    name + ' could not complete ' + method + '.');
            });
            this._notices = new NotificationMonitor(
                Main.messageTray, new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'}),
                Main.sessionMode, startPreviewTimer, render);
            this._view.mount(Main.panel);
            this._notices.start();
            this._players.start();
            render();
        } catch (error) {
            this.disable();
            throw error;
        }
    }

    disable() {
        // Disconnect producers before destroying actors, including on session lock.
        this._notices?.destroy();
        this._players?.destroy();
        this._view?.destroy();
        this._notices = null;
        this._players = null;
        this._view = null;
    }
}
