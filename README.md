# Clockside Island

A compact media player beside the GNOME clock. Play a song in Spotify and its title appears in a dark, rounded pill. Pause it from the top bar, or click the title for the artist and transport controls. An incoming notification briefly borrows the same space.

![Layout illustration of a Spotify track and its playback controls beside the clock, followed by a notification headline](docs/panel-preview.png)

*Layout preview with sample media and notification data. The menu uses your GNOME theme.*

## Install on Fedora Workstation

Clockside Island targets GNOME Shell 48–51, including GNOME 50 on Fedora Workstation 44. Check your desktop and Shell version in a terminal.

```sh
echo "$XDG_CURRENT_DESKTOP"
gnome-shell --version
```

The desktop value should include `GNOME`. The extension uses the local session bus to control the Spotify app you already use.

1. Save `clockside-island@local.shell-extension.zip` in your Downloads folder. Leave the archive zipped and run the following command.

   ```sh
   gnome-extensions install ~/Downloads/clockside-island@local.shell-extension.zip
   ```

2. Sign out of GNOME and sign back in so the Shell discovers the extension.

3. Enable the island, then start a track in Spotify.

   ```sh
   gnome-extensions enable clockside-island@local
   ```

If you downloaded the source repository, follow **Build from source** below to create the installable archive.

## Using the island

| Action | What happens |
| --- | --- |
| Play music | The track title appears immediately to the left of the clock. |
| Click the small play/pause button | Playback toggles directly from the panel. |
| Click the track title | The menu shows the player, playback state, song, artist, and **Previous**, **Play/Pause**, **Stop** and **Next** controls. |
| Receive a notification | A bell and headline appear for up to five seconds. Click the headline, then the notification row, to open the app's notification action. |
| Close your media players | The island folds away after any current headline expires. Click the clock for GNOME’s calendar and notification history. |

Spotify Desktop, VLC and browser sessions can supply media through MPRIS. Playing sessions take priority over paused ones, and Spotify wins ties within the same playback state. A stopped player stays available for replay if it still reports a track. Unavailable controls appear dimmed. Each app decides how it handles a supported command.

Notification previews show titles only. They follow GNOME’s Do Not Disturb and per-app banner preferences. The newest headline replaces the previous one, and GNOME continues to handle banners, history and notification actions.

## Build from source

From the repository root, run the packager with Python 3.9 or newer.

```sh
python3 scripts/package.py
gnome-extensions install ./dist/clockside-island@local.shell-extension.zip
```

Sign out, sign back in and enable the extension as described above. To update an existing installation, rebuild, install the archive with `gnome-extensions install --force ./dist/clockside-island@local.shell-extension.zip`, and sign out and back in.

## Project layout

| Path | Responsibility |
| --- | --- |
| `extension/extension.js` | Connects the media monitor, notification monitor and view. Defines the preview duration and releases resources on disable. |
| `extension/media/mprisBus.js` | Reads the session bus, subscribes to player properties and sends playback commands. |
| `extension/media/playerMonitor.js` | Tracks apps as they open, close and restart. Pins commands to the displayed player’s connection. |
| `extension/media/playerState.js` | Interprets track metadata and capabilities and decides which player to display. |
| `extension/notifications/notificationMonitor.js` | Handles incoming headlines, expiry, notification actions and banner preferences. |
| `extension/ui/` | Contains the panel pill, expanded menu and reusable playback button. |
| `extension/stylesheet.css` | Sets the island’s colors, sizing and focus states. |
| `extension/metadata.json` | Declares the extension ID and target Shell versions. |
| `scripts/package.py` | Builds the installable ZIP from the contents of `extension/`. |
| `tests/` | Exercises player selection, controls, restarts, notifications and cleanup. |

To adjust the preview duration, edit `PREVIEW_MS` in `extension/extension.js`. To change the compact title width, edit `.clockside-headline` in the stylesheet.

## Test

Run the behavior tests with Node.js 18 or newer. They use Node’s built-in test runner and have no package dependencies.

```sh
node --test tests/*.test.js
```

For a desktop check, start a Spotify track, pause and resume from the pill, then try **Next** and **Stop** in the menu. While a song is playing, send a test notification and confirm the title returns after five seconds. Repeat with Do Not Disturb enabled to check suppression.

```sh
notify-send "Clockside test" "Desktop notification preview"
```

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The extension ID is missing after installation | Sign out and back in, then run `gnome-extensions info clockside-island@local`. |
| The extension is enabled but the island is hidden | Start a track. Run `busctl --user list \| grep org.mpris.MediaPlayer2` to see which players advertise a session. |
| A control is dimmed | The selected player reports that the action is unavailable in its current state. |
| Notification headlines do not appear | Check **Settings → Notifications**, the app’s banner setting and Do Not Disturb. |
| GNOME reports an extension error | Check the Shell version and inspect `journalctl --user -b -o cat _COMM=gnome-shell` for entries containing `Clockside Island` or `clockside-island`. |

## Uninstall

```sh
gnome-extensions disable clockside-island@local
gnome-extensions uninstall clockside-island@local
```

## References

- [Fedora Workstation 44 and GNOME 50](https://fedoramagazine.org/whats-new-fedora-workstation-44/)
- [MPRIS media player interface](https://specifications.freedesktop.org/mpris/latest/Player_Interface.html)
- [GNOME Shell extension development](https://gjs.guide/extensions/development/creating.html)
- [GNOME Shell notifications and policies](https://gjs.guide/extensions/topics/notifications.html)
