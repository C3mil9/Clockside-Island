import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {setAvailable, transportButton, updateToggle} from './transportButton.js';

const CONTROLS = [
    ['previous', 'media-skip-backward-symbolic', 'Previous track'],
    ['toggle', 'media-playback-start-symbolic', 'Play'],
    ['stop', 'media-playback-stop-symbolic', 'Stop playback'],
    ['next', 'media-skip-forward-symbolic', 'Next track'],
];

function detailLabel(styleClass) {
    const label = new St.Label({style_class: styleClass, x_expand: true});
    label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    return label;
}

export class PlayerMenu {
    constructor(menu, runAction, openNotice) {
        this._notice = new PopupMenu.PopupMenuItem('');
        const bell = new St.Icon({
            icon_name: 'preferences-system-notifications-symbolic',
            style_class: 'clockside-notice-icon',
        });
        this._notice.insert_child_at_index(bell, 0);
        this._notice.label.add_style_class_name('clockside-notice-title');
        this._notice.label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this._notice.connect('activate', openNotice);
        menu.addMenuItem(this._notice);

        const rowOptions = {reactive: false, activate: false, can_focus: false, hover: false};
        this._details = new PopupMenu.PopupBaseMenuItem(rowOptions);
        const record = new St.Icon({
            icon_name: 'media-optical-symbolic',
            style_class: 'clockside-record',
            y_align: Clutter.ActorAlign.CENTER,
        });
        const info = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'clockside-details',
            x_expand: true,
        });
        this._source = detailLabel('clockside-source');
        this._title = detailLabel('clockside-title');
        this._artist = detailLabel('clockside-artist');
        info.add_child(this._source);
        info.add_child(this._title);
        info.add_child(this._artist);
        this._details.add_child(record);
        this._details.add_child(info);
        menu.addMenuItem(this._details);

        // These are sibling St.Buttons, each with keyboard focus and an
        // accessible name. A transport action keeps the menu open.
        this._controls = new PopupMenu.PopupBaseMenuItem(rowOptions);
        const row = new St.BoxLayout({style_class: 'clockside-controls', x_expand: true});
        this._buttons = {};
        for (const [action, icon, label] of CONTROLS) {
            const style = action === 'toggle'
                ? 'clockside-control clockside-primary'
                : 'clockside-control';
            const button = transportButton(icon, label, style, () => runAction(action));
            this._buttons[action] = button;
            row.add_child(button);
        }
        this._controls.add_child(row);
        menu.addMenuItem(this._controls);
    }

    update(player, notice) {
        this._notice.visible = Boolean(notice);
        if (notice) {
            this._notice.label.text = notice.source + ' · ' + notice.title;
            this._notice.accessible_name = 'Open notification: ' + this._notice.label.text;
        }
        this._details.visible = Boolean(player);
        this._controls.visible = Boolean(player);
        if (!player)
            return;

        this._source.text = player.name + ' · ' + player.status;
        this._title.text = player.title;
        this._artist.text = player.artist;
        this._artist.visible = Boolean(player.artist);
        updateToggle(this._buttons.toggle, player);
        for (const action of ['previous', 'stop', 'next'])
            setAvailable(this._buttons[action], Boolean(player.methods[action]));
    }
}
