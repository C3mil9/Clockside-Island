import assert from 'node:assert/strict';
import test from 'node:test';

import {NotificationMonitor} from '../extension/notifications/notificationMonitor.js';

// Model the part of a GObject signal emitter used by the monitor. Failing on a
// second disconnect also catches lifecycle bugs that would warn in GNOME Shell.
class Signals {
    listeners = new Map();
    nextId = 1;

    connect(signal, handler) {
        const id = this.nextId++;
        this.listeners.set(id, {signal, handler});
        return id;
    }

    disconnect(id) {
        assert.ok(this.listeners.delete(id), 'disconnect an existing listener');
    }

    emit(name, ...values) {
        for (const {signal, handler} of [...this.listeners.values()]) {
            if (signal === name)
                handler(this, ...values);
        }
    }
}

function source(title) {
    const policy = Object.assign(new Signals(), {enable: true, showBanners: true});
    return Object.assign(new Signals(), {title, policy});
}

function notification(title) {
    return Object.assign(new Signals(), {
        title,
        activated: false,
        activate() { this.activated = true; },
    });
}

function fixture() {
    const mail = source('Mail');
    const tray = Object.assign(new Signals(), {getSources: () => [mail]});
    const settings = Object.assign(new Signals(), {
        banners: true,
        get_boolean(key) {
            assert.equal(key, 'show-banners');
            return this.banners;
        },
    });
    const session = Object.assign(new Signals(), {hasNotifications: true, isLocked: false});
    const timers = new Set();
    const startTimer = callback => {
        timers.add(callback);
        return () => timers.delete(callback);
    };
    const monitor = new NotificationMonitor(tray, settings, session, startTimer, () => {});
    monitor.start();
    return {mail, tray, settings, session, timers, monitor};
}

test('shows new requests from existing and new sources, replacing the earlier timeout', () => {
    const {mail, tray, timers, monitor} = fixture();
    assert.equal(monitor.preview, null);
    const first = notification('Inbox');
    mail.emit('notification-request-banner', first);
    const [oldTimer] = timers;
    const chat = source('Chat');
    tray.emit('source-added', chat);
    chat.emit('notification-request-banner', notification('Hello\n again'));
    assert.deepEqual(monitor.preview, {source: 'Chat', title: 'Hello again'});
    assert.equal(first.listeners.size, 0);
    assert.equal(timers.has(oldTimer), false);
    assert.equal(timers.size, 1);
    const [expire] = timers;
    timers.delete(expire);
    expire();
    assert.equal(monitor.preview, null);
    monitor.destroy();
    assert.equal(chat.listeners.size, 0);
});

test('respects global, per-app, session and tray banner settings', () => {
    const {mail, tray, settings, session, monitor} = fixture();
    const send = () => mail.emit('notification-request-banner', notification('Message'));
    settings.banners = false;
    send();
    assert.equal(monitor.preview, null);
    settings.banners = true;
    mail.policy.showBanners = false;
    send();
    assert.equal(monitor.preview, null);
    mail.policy.showBanners = true;
    session.isLocked = true;
    send();
    assert.equal(monitor.preview, null);
    session.isLocked = false;
    tray.bannerBlocked = true;
    send();
    assert.equal(monitor.preview, null);
    tray.bannerBlocked = false;
    send();
    assert.ok(monitor.preview);
    settings.banners = false;
    settings.emit('changed::show-banners');
    assert.equal(monitor.preview, null);
    settings.banners = true;
    send();
    mail.policy.enable = false;
    mail.policy.emit('notify');
    assert.equal(monitor.preview, null);
    monitor.destroy();
});

test('opens the original notification from the menu and releases its handlers', () => {
    const {mail, tray, timers, monitor} = fixture();
    const item = notification('Meeting');
    mail.emit('notification-request-banner', item);
    tray.bannerBlocked = true; // Opening a panel menu can block new banners.
    monitor.activate();
    assert.equal(item.activated, true);
    assert.equal(item.listeners.size, 0);
    assert.equal(timers.size, 0);
    assert.equal(monitor.preview, null);
    monitor.destroy();
});

test('withdrawal, source removal and disable release timers and signals', () => {
    const {mail, tray, settings, session, timers, monitor} = fixture();
    const item = notification('Temporary');
    mail.emit('notification-request-banner', item);
    item.emit('destroy');
    assert.equal(monitor.preview, null);
    mail.emit('notification-request-banner', item);
    tray.emit('source-removed', mail);
    assert.equal(monitor.preview, null);
    tray.emit('source-added', mail);
    mail.emit('notification-request-banner', item);
    monitor.destroy();
    assert.equal(timers.size, 0);
    for (const emitter of [item, mail.policy, mail, tray, settings, session])
        assert.equal(emitter.listeners.size, 0);
});
