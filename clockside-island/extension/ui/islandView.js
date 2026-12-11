import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

import {PlayerMenu} from './playerMenu.js';
import {transportButton, updateToggle} from './transportButton.js';

export class IslandView {
    constructor(runAction, openNotice) {
        this._slot = new St.BoxLayout({
            style_class: 'clockside-island',
            y_align: Clutter.ActorAlign.CENTER,
            visible: false,
        });
        this._summary = new PanelMenu.Button(0.5, 'Clockside Island');
        this._summary.add_style_class_name('clockside-summary');
        this._face = new St.BoxLayout({
            style_class: 'clockside-face',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._glyph = new St.Icon({style_class: 'clockside-glyph'});
        this._headline = new St.Label({
            style_class: 'clockside-headline',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._headline.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this._face.add_child(this._glyph);
        this._face.add_child(this._headline);
        this._summary.add_child(this._face);
        this._slot.add_child(this._summary.container ?? this._summary);

        // Keep the quick button outside the menu trigger. The same click must
        // never both pause a song and expand the island.
        this._quick = transportButton('media-playback-start-symbolic', 'Play',
            'clockside-quick', () => runAction('toggle'));
        this._slot.add_child(this._quick);
        this._menu = new PlayerMenu(this._summary.menu, runAction, openNotice);
    }

    mount(panel) {
        // Follow the clock's actual panel box when a layout extension moved it.
        const dateMenu = panel.statusArea.dateMenu;
        const clock = dateMenu?.container ?? dateMenu;
        const clockBox = clock?.get_parent();
        if (clockBox)
            clockBox.insert_child_below(this._slot, clock);
        else
            panel._centerBox.insert_child_at_index(this._slot, 0);

        this._manager = panel.menuManager;
        this._manager.addMenu(this._summary.menu);
    }

    update(player, notice) {
        this._menu.update(player, notice);
        if (!notice && !player) {
            this._summary.menu.close();
            this._slot.hide();
            return;
        }

        const text = notice?.title ?? player.title;
        const icon = notice
            ? 'preferences-system-notifications-symbolic'
            : 'audio-x-generic-symbolic';
        const changed = text !== this._headline.text || this._glyph.icon_name !== icon;
        this._glyph.icon_name = icon;
        this._headline.text = text;
        this._summary.accessible_name = notice
            ? notice.source + ', ' + text
            : [player.name, player.title, player.artist, player.status].filter(Boolean).join(', ');
        if (notice)
            this._slot.add_style_class_name('clockside-notifying');
        else
            this._slot.remove_style_class_name('clockside-notifying');
        this._quick.visible = Boolean(player);
        if (player)
            updateToggle(this._quick, player);

        this._slot.show();
        if (changed) {
            this._face.remove_transition('opacity');
            this._face.opacity = 130;
            this._face.ease({
                opacity: 255,
                duration: 160,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
        }
    }

    destroy() {
        this._manager?.removeMenu(this._summary.menu);
        this._summary.destroy();
        this._slot.destroy();
    }
}
