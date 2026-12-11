import {singleLine} from '../text.js';

// Only listen for new banner requests. Reading the backlog when the extension
// starts would replay notifications the user has already seen.
export class NotificationMonitor {
    constructor(tray, settings, session, startTimer, onChange) {
        this._tray = tray;
        this._settings = settings;
        this._session = session;
        this._startTimer = startTimer;
        this._onChange = onChange;
        this._sources = new Map();
        this.preview = null;
    }

    start() {
        this._addId = this._tray.connect('source-added', (_tray, source) => this._watch(source));
        this._removeId = this._tray.connect('source-removed', (_tray, source) => {
            if (this._current?.source === source)
                this._clear();
            const id = this._sources.get(source);
            if (id)
                source.disconnect(id);
            this._sources.delete(source);
        });
        this._settingsId = this._settings.connect(
            'changed::show-banners', () => this._checkPolicy());
        this._sessionId = this._session.connect('updated', () => this._checkPolicy());
        for (const source of this._tray.getSources())
            this._watch(source);
    }

    _watch(source) {
        if (this._sources.has(source))
            return;
        const id = source.connect('notification-request-banner', (_source, notification) => {
            if (this._allowed(source) && !this._tray.bannerBlocked)
                this._show(source, notification);
        });
        this._sources.set(source, id);
    }

    _allowed(source) {
        return this._settings.get_boolean('show-banners') &&
            source.policy?.showBanners === true && source.policy.enable !== false &&
            this._session.hasNotifications !== false && !this._session.isLocked &&
            !this._session.isGreeter;
    }

    _checkPolicy() {
        if (this._current && !this._allowed(this._current.source))
            this._clear();
    }

    _show(source, notification) {
        // Replace the previous timer, notification and policy listener as a unit.
        // Its expiry must never erase a newer headline.
        this._clear(false);
        const policy = source.policy;
        const destroyId = notification.connect('destroy', () => this._clear());
        const policyId = policy.connect('notify', () => this._checkPolicy());
        this._current = {source, notification, policy, destroyId, policyId};
        this.preview = {
            source: singleLine(source.title) || 'Notification',
            title: singleLine(notification.title) || 'New notification',
        };
        this._cancelTimer = this._startTimer(() => {
            this._cancelTimer = null;
            this._clear();
        });
        this._onChange();
    }

    activate() {
        const current = this._current;
        if (!current)
            return;
        // GNOME can block new banners while a panel menu is open. Opening the
        // original notification is an explicit action on an existing preview.
        const allowed = this._allowed(current.source);
        this._clear();
        if (allowed)
            current.notification.activate();
    }

    _clear(publish = true) {
        if (!this._current)
            return;
        this._cancelTimer?.();
        this._cancelTimer = null;
        const {notification, policy, destroyId, policyId} = this._current;
        notification.disconnect(destroyId);
        policy.disconnect(policyId);
        this._current = null;
        this.preview = null;
        if (publish)
            this._onChange();
    }

    destroy() {
        this._clear(false);
        for (const [source, id] of this._sources)
            source.disconnect(id);
        this._sources.clear();
        if (this._addId)
            this._tray.disconnect(this._addId);
        if (this._removeId)
            this._tray.disconnect(this._removeId);
        if (this._settingsId)
            this._settings.disconnect(this._settingsId);
        if (this._sessionId)
            this._session.disconnect(this._sessionId);
    }
}
