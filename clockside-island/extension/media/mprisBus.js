import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {PLAYER_PROPERTIES} from './playerState.js';

const BUS = 'org.freedesktop.DBus';
const BUS_PATH = '/org/freedesktop/DBus';
const PLAYER_PATH = '/org/mpris/MediaPlayer2';
const ROOT_INTERFACE = 'org.mpris.MediaPlayer2';
const PLAYER_INTERFACE = ROOT_INTERFACE + '.Player';
const CALL_TIMEOUT_MS = 5000;

// Keep all GIO details here so player selection and lifecycle can run in tests
// without starting a desktop. Never start an app just to read or control it.
export class MprisBus {
    constructor() {
        this._connection = Gio.DBus.session;
    }

    newRequest() {
        return new Gio.Cancellable();
    }

    watchOwners(onChange) {
        const id = this._connection.signal_subscribe(
            BUS, BUS, 'NameOwnerChanged', BUS_PATH, ROOT_INTERFACE,
            Gio.DBusSignalFlags.MATCH_ARG0_NAMESPACE,
            (_connection, _sender, _path, _iface, _signal, parameters) => {
                const [name, , owner] = parameters.deepUnpack();
                onChange(name, owner);
            });
        return () => this._connection.signal_unsubscribe(id);
    }

    async listNames(request) {
        const [names] = await this._call(BUS, BUS_PATH, BUS, 'ListNames', null, request);
        return names;
    }

    async getOwner(name, request) {
        const args = new GLib.Variant('(s)', [name]);
        const [owner] = await this._call(BUS, BUS_PATH, BUS, 'GetNameOwner', args, request);
        return owner;
    }

    async getIdentity(owner, request) {
        const args = new GLib.Variant('(ss)', [ROOT_INTERFACE, 'Identity']);
        const [identity] = await this._call(
            owner, PLAYER_PATH, 'org.freedesktop.DBus.Properties', 'Get', args, request);
        return identity;
    }

    async openPlayer(owner, request) {
        const flags = Gio.DBusProxyFlags.DO_NOT_AUTO_START |
            Gio.DBusProxyFlags.GET_INVALIDATED_PROPERTIES;
        const proxy = await new Promise((resolve, reject) => {
            Gio.DBusProxy.new(
                this._connection, flags, null, owner, PLAYER_PATH, PLAYER_INTERFACE,
                request, (_source, result) => {
                    try {
                        resolve(Gio.DBusProxy.new_finish(result));
                    } catch (error) {
                        reject(error);
                    }
                });
        });

        return {
            read() {
                const values = {};
                for (const key of PLAYER_PROPERTIES)
                    values[key] = proxy.get_cached_property(key)?.recursiveUnpack();
                return values;
            },
            watch(onChange) {
                const id = proxy.connect('g-properties-changed', (_proxy, changed, invalidated) => {
                    const keys = [...Object.keys(changed.deepUnpack()), ...invalidated];
                    if (keys.some(key => PLAYER_PROPERTIES.includes(key)))
                        onChange();
                });
                return () => proxy.disconnect(id);
            },
        };
    }

    send(owner, method, request) {
        return this._call(owner, PLAYER_PATH, PLAYER_INTERFACE, method, null, request);
    }

    _call(destination, path, iface, method, parameters, request) {
        return new Promise((resolve, reject) => {
            this._connection.call(
                destination, path, iface, method, parameters, null,
                Gio.DBusCallFlags.NO_AUTO_START, CALL_TIMEOUT_MS, request,
                (connection, result) => {
                    try {
                        resolve(connection.call_finish(result).recursiveUnpack());
                    } catch (error) {
                        reject(error);
                    }
                });
        });
    }
}
