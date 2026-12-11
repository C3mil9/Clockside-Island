import assert from 'node:assert/strict';
import test from 'node:test';
import {setImmediate as settle} from 'node:timers/promises';

import {PlayerMonitor} from '../extension/media/playerMonitor.js';

const SPOTIFY = 'org.mpris.MediaPlayer2.spotify';
const VLC = 'org.mpris.MediaPlayer2.vlc';

function deferred() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return {promise, resolve};
}

function fixture() {
    const owners = new Map();
    const players = new Map();
    const commands = [];
    const errors = [];
    const bus = {
        newRequest() {
            return {cancel() { this.cancelled = true; }};
        },
        watchOwners(callback) {
            this.announce = callback;
            return () => { this.announce = null; };
        },
        listNames: async () => [...owners.keys()],
        getOwner: async name => owners.get(name),
        openPlayer: async owner => players.get(owner),
        getIdentity: async owner => players.get(owner).identity,
        send: async (owner, method) => { commands.push([owner, method]); },
    };

    function add(name, owner, status = 'Playing') {
        const state = {
            PlaybackStatus: status,
            CanControl: true, CanPlay: true, CanPause: true, CanGoPrevious: true, CanGoNext: true,
            Metadata: {'xesam:title': owner},
        };
        const connection = {
            state,
            identity: name === SPOTIFY ? 'Spotify' : 'VLC',
            read: () => state,
            watch(callback) {
                this.changed = callback;
                return () => { this.changed = null; };
            },
        };
        owners.set(name, owner);
        players.set(owner, connection);
        bus.announce?.(name, owner);
        return connection;
    }

    const monitor = new PlayerMonitor(bus, () => {}, (...args) => errors.push(args));
    return {add, bus, monitor, commands, errors};
}

test('discovers existing apps, tracks metadata, dispatches all controls and handles exits', async () => {
    const {add, bus, monitor, commands} = fixture();
    const spotify = add(SPOTIFY, ':1.8', 'Paused');
    await monitor.start();
    await settle();
    await monitor.run('toggle');
    spotify.state.PlaybackStatus = 'Playing';
    spotify.state.Metadata = {'xesam:title': 'Track two'};
    spotify.changed();
    assert.equal(monitor.active.title, 'Track two');
    for (const action of ['toggle', 'previous', 'stop', 'next'])
        await monitor.run(action);
    assert.deepEqual(commands.map(([, method]) => method),
        ['Play', 'Pause', 'Previous', 'Stop', 'Next']);
    assert.ok(commands.every(([owner]) => owner === ':1.8'));

    add(VLC, ':1.9');
    await settle();
    assert.equal(monitor.active.busName, SPOTIFY);
    bus.announce(SPOTIFY, '');
    assert.equal(monitor.active.name, 'VLC');
    assert.equal(spotify.changed, null);
    monitor.destroy();
    assert.equal(bus.announce, null);
    assert.equal(monitor.active, null);
});

test('a delayed startup enumeration cannot resurrect an exited player', async () => {
    const {bus, monitor} = fixture();
    const list = deferred();
    bus.listNames = () => list.promise;
    let ownerLookups = 0;
    bus.getOwner = async () => { ownerLookups++; };
    const ready = monitor.start();
    bus.announce(SPOTIFY, '');
    list.resolve([SPOTIFY]);
    await ready;
    assert.equal(ownerLookups, 0);
    assert.equal(monitor.active, null);
    monitor.destroy();
});

test('a late identity reply cannot overwrite a restarted player', async () => {
    const {add, bus, monitor, commands} = fixture();
    const oldIdentity = deferred();
    bus.getIdentity = owner => owner === ':1.1' ? oldIdentity.promise : Promise.resolve('New app');
    await monitor.start();
    const old = add(SPOTIFY, ':1.1');
    await settle();
    add(SPOTIFY, ':1.2');
    await settle();
    oldIdentity.resolve('Old app');
    await settle();
    assert.equal(old.changed, null);
    assert.equal(monitor.active.name, 'New app');
    await monitor.run('next');
    assert.deepEqual(commands, [[':1.2', 'Next']]);
    monitor.destroy();
});

test('disable cancels a pending connection and discards its late reply', async () => {
    const {add, bus, monitor} = fixture();
    const open = deferred();
    let request;
    bus.openPlayer = (_owner, token) => { request = token; return open.promise; };
    await monitor.start();
    const player = add(VLC, ':1.4');
    monitor.destroy();
    open.resolve(player);
    await settle();
    assert.equal(request.cancelled, true);
    assert.equal(player.changed, undefined);
    assert.equal(monitor.active, null);
});

test('reports a rejected command but discards errors from a departed owner', async () => {
    const {add, bus, monitor, errors} = fixture();
    await monitor.start();
    add(VLC, ':1.5');
    await settle();
    bus.send = async () => { throw new Error('Unsupported'); };
    await monitor.run('stop');
    assert.equal(errors.length, 1);
    assert.deepEqual(errors[0].slice(0, 2), ['VLC', 'Stop']);
    const command = monitor.run('stop');
    bus.announce(VLC, '');
    await command;
    assert.equal(errors.length, 1);
    monitor.destroy();
});
