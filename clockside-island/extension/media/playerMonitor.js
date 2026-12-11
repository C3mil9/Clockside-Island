import {choosePlayer, describePlayer, isPlayerName} from './playerState.js';

export class PlayerMonitor {
    constructor(bus, onChange, onCommandError) {
        this._bus = bus;
        this._onChange = onChange;
        this._onCommandError = onCommandError;
        this._entries = new Map();
        this.active = null;
    }

    async start() {
        const request = this._bus.newRequest();
        this._discovery = request;
        let changedDuringList = new Set();

        try {
            // Subscribe before listing. A late ListNames reply must not resurrect
            // a closed player or overwrite a replacement with an older connection.
            this._unwatch = this._bus.watchOwners((name, owner) => {
                if (!isPlayerName(name))
                    return;
                changedDuringList?.add(name);
                this._remove(name);
                if (owner)
                    this._add(name, owner);
            });

            const names = await this._bus.listNames(request);
            if (this._discovery !== request)
                return;
            for (const name of names) {
                if (isPlayerName(name) && !changedDuringList.has(name))
                    this._add(name, null);
            }
        } catch (error) {
            if (this._discovery === request)
                console.warn('Clockside Island: media discovery failed', error.message);
        } finally {
            changedDuringList = null;
        }
    }

    async _add(name, knownOwner) {
        const entry = {request: this._bus.newRequest(), state: null};
        this._entries.set(name, entry);
        try {
            // Pin all calls to the unique owner. A restarted app may reuse the
            // same public name while a previous command is still in flight.
            entry.owner = knownOwner ?? await this._bus.getOwner(name, entry.request);
            if (this._entries.get(name) !== entry)
                return;
            const player = await this._bus.openPlayer(entry.owner, entry.request);
            if (this._entries.get(name) !== entry)
                return;

            let identity = null;
            const refresh = () => {
                entry.state = describePlayer(name, identity, player.read());
                this._publish();
            };
            entry.unwatch = player.watch(refresh);
            refresh();

            // Identity is cosmetic. Show the track as soon as it is available.
            try {
                identity = await this._bus.getIdentity(entry.owner, entry.request);
            } catch {
                return;
            }
            if (this._entries.get(name) === entry)
                refresh();
        } catch (error) {
            if (this._entries.get(name) === entry) {
                this._remove(name);
                console.debug('Clockside Island: media player unavailable', name, error.message);
            }
        }
    }

    _publish() {
        const states = Array.from(this._entries.values(), entry => entry.state);
        const next = choosePlayer(states);
        if (next !== this.active) {
            this.active = next;
            this._onChange();
        }
    }

    async run(action) {
        const player = this.active;
        const method = player?.methods[action];
        if (!method)
            return;
        const entry = this._entries.get(player.busName);
        try {
            await this._bus.send(entry.owner, method, entry.request);
        } catch (error) {
            if (this._entries.get(player.busName) === entry)
                this._onCommandError(player.name, method, error);
        }
    }

    _remove(name, publish = true) {
        const entry = this._entries.get(name);
        if (!entry)
            return;
        this._entries.delete(name);
        entry.request.cancel();
        entry.unwatch?.();
        if (publish)
            this._publish();
    }

    destroy() {
        this._unwatch?.();
        this._unwatch = null;
        this._discovery?.cancel();
        this._discovery = null;
        for (const name of this._entries.keys())
            this._remove(name, false);
        this.active = null;
    }
}
