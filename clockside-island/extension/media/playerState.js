import {singleLine} from '../text.js';

const BUS_PREFIX = 'org.mpris.MediaPlayer2.';
const STATUS_PRIORITY = {Playing: 3, Paused: 2, Stopped: 1};

export const PLAYER_PROPERTIES = [
    'PlaybackStatus', 'Metadata', 'CanControl', 'CanPlay', 'CanPause',
    'CanGoPrevious', 'CanGoNext',
];

export function isPlayerName(name) {
    // playerctld forwards other players. Showing it would count a player twice.
    return name.startsWith(BUS_PREFIX) && name !== BUS_PREFIX + 'playerctld';
}

function shortName(busName) {
    const [app] = busName.slice(BUS_PREFIX.length).split('.');
    return app.charAt(0).toUpperCase() + app.slice(1);
}

export function describePlayer(busName, identity, properties) {
    const status = properties.PlaybackStatus;
    const metadata = properties.Metadata ?? {};
    const title = singleLine(metadata['xesam:title']);

    // A browser with no loaded media should leave the clock area free.
    if (!Object.hasOwn(STATUS_PRIORITY, status) || (status === 'Stopped' && !title))
        return null;

    const artists = metadata['xesam:artist'];
    const artist = Array.isArray(artists)
        ? artists.map(singleLine).filter(Boolean).join(', ')
        : singleLine(artists);
    const name = singleLine(identity) || shortName(busName);
    const control = properties.CanControl === true;

    return {
        busName,
        name,
        status,
        title: title || name,
        artist,
        // MPRIS defines no CanStop flag. A controllable, non-stopped player
        // can be asked to stop. Some players may still reject that request.
        methods: {
            previous: control && properties.CanGoPrevious === true ? 'Previous' : null,
            toggle: control ? playbackMethod(status, properties) : null,
            stop: control && status !== 'Stopped' ? 'Stop' : null,
            next: control && properties.CanGoNext === true ? 'Next' : null,
        },
    };
}

function playbackMethod(status, properties) {
    if (status === 'Playing')
        return properties.CanPause === true ? 'Pause' : null;

    return properties.CanPlay === true ? 'Play' : null;
}

function isSpotify(busName) {
    const spotify = BUS_PREFIX + 'spotify';
    return busName === spotify || busName.startsWith(spotify + '.');
}

function prefer(candidate, current) {
    if (candidate.status !== current.status)
        return STATUS_PRIORITY[candidate.status] > STATUS_PRIORITY[current.status];

    // Prefer Spotify only among players in the same playback state.
    if (isSpotify(candidate.busName) !== isSpotify(current.busName))
        return isSpotify(candidate.busName);

    return candidate.busName < current.busName;
}

export function choosePlayer(players) {
    let current = null;
    for (const candidate of players) {
        if (candidate && (!current || prefer(candidate, current)))
            current = candidate;
    }
    return current;
}
