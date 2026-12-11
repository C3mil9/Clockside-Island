import Clutter from 'gi://Clutter';
import St from 'gi://St';

export function transportButton(iconName, label, styleClass, onClick) {
    const button = new St.Button({
        style_class: styleClass,
        accessible_name: label,
        can_focus: true,
        track_hover: true,
        y_align: Clutter.ActorAlign.CENTER,
        child: new St.Icon({icon_name: iconName, style_class: 'clockside-control-icon'}),
    });
    button.connect('clicked', onClick);
    return button;
}

export function setAvailable(button, available) {
    button.reactive = available;
    button.can_focus = available;
    if (available)
        button.remove_style_pseudo_class('insensitive');
    else
        button.add_style_pseudo_class('insensitive');
}

export function updateToggle(button, player) {
    const playing = player.status === 'Playing';
    button.child.icon_name = playing
        ? 'media-playback-pause-symbolic'
        : 'media-playback-start-symbolic';
    button.accessible_name = (playing ? 'Pause ' : 'Play ') + player.name;
    setAvailable(button, Boolean(player.methods.toggle));
}
