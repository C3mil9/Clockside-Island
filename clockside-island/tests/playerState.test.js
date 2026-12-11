import assert from 'node:assert/strict';
import test from 'node:test';

import {choosePlayer, describePlayer, isPlayerName} from '../extension/media/playerState.js';

function player(app, status, options = {}) {
    return describePlayer('org.mpris.MediaPlayer2.' + app, '', {
        PlaybackStatus: status,
        Metadata: {'xesam:title': 'Night Train'},
        CanControl: true,
        CanPlay: true,
        CanPause: true,
        ...options,
    });
}

test('reads title and multiple artists as single-line plain text', () => {
    const track = player('spotify', 'Playing', {
        Metadata: {'xesam:title': ' A\n<live> ', 'xesam:artist': [' Ella ', '', 'Duke']},
    });
    assert.equal(track.title, 'A <live>');
    assert.equal(track.artist, 'Ella, Duke');
    assert.equal(track.name, 'Spotify');
});

test('a playing player wins, then Spotify, then a stable bus name', () => {
    const spotify = player('spotify.instance42', 'Paused');
    const vlc = player('vlc', 'Playing');
    const browser = player('firefox', 'Playing');
    assert.equal(choosePlayer([spotify, vlc]), vlc);
    assert.equal(choosePlayer([vlc, browser]), browser);
    assert.equal(choosePlayer([browser, vlc]), browser);
    const playingSpotify = player('spotify', 'Playing');
    assert.equal(choosePlayer([vlc, playingSpotify, browser]), playingSpotify);
});

test('ignores empty stopped sessions and preserves a stopped track for replay', () => {
    assert.equal(player('firefox', 'Stopped', {Metadata: {}}), null);
    assert.equal(player('vlc', undefined), null);
    assert.equal(choosePlayer([null]), null);
    const stopped = player('vlc', 'Stopped');
    assert.equal(stopped.methods.toggle, 'Play');
    assert.equal(stopped.methods.stop, null);
    assert.equal(player('vlc', 'Playing', {Metadata: {}}).title, 'Vlc');
});

test('maps actions to each distinct capability, including play-only streams', () => {
    assert.deepEqual(player('vlc', 'Playing', {CanGoNext: true}).methods, {
        previous: null, toggle: 'Pause', stop: 'Stop', next: 'Next',
    });
    assert.equal(player('vlc', 'Paused', {CanPause: false}).methods.toggle, 'Play');
    assert.equal(player('vlc', 'Playing', {CanPause: false}).methods.toggle, null);
    assert.equal(player('vlc', 'Paused', {CanPlay: false}).methods.toggle, null);
    assert.deepEqual(player('vlc', 'Playing', {
        CanControl: false, CanGoPrevious: true, CanGoNext: true,
    }).methods, {previous: null, toggle: null, stop: null, next: null});
});

test('filters D-Bus names and the forwarding service', () => {
    assert.equal(isPlayerName('org.mpris.MediaPlayer2.firefox.instance101'), true);
    assert.equal(isPlayerName('org.mpris.MediaPlayer2.playerctld'), false);
    assert.equal(isPlayerName('org.freedesktop.Notifications'), false);
});
