# trifold

Bundles Gmail, Outlook, Google Calendar and Google Drive into one simple Windows app, with native notifications.

Built with Electron. Supports one Google account and one personal Outlook account (`outlook.live.com`).

## Build and run

Needs Node.js 22.12 or newer.

```powershell
npm install
npm run package
.\out\Trifold-win32-x64\Trifold.exe
```

The first launch adds Trifold to the Start menu. Windows needs that shortcut to show notifications, so don't delete it. If you move the folder, start `Trifold.exe` once from its new place to update the shortcut.

Quit Trifold from the tray before packaging again, or its files will be locked.

| Command | What it does |
|---|---|
| `npm start` | Runs from source. Shares its profile with the packaged app, so quit that first. |
| `npm test` | Tests the link routing |
| `npm run package` | Builds `out\Trifold-win32-x64` |

## Using it

- Sign in to Gmail first. Calendar and Drive share that sign-in and open by themselves.
- Closing the window hides it to the tray, because notifications only arrive while Trifold is running. To exit, right-click the tray icon and choose **Quit**.
- **Start with Windows** is in the tray menu.
- Documents open in the Drive tab, one at a time, and the last one comes back after a restart. Click **Drive** again to return to your files.
- Links to documents in Gmail and Calendar open in your browser, so they never replace the one you have open.
- `Ctrl+1` to `Ctrl+4` switch services. `Ctrl+R` reloads.

### Notifications

| Service | Turn it on |
|---|---|
| Gmail | Settings → See all settings → General → Desktop notifications, then **Save Changes** |
| Calendar | Settings → Notification settings → Desktop notifications |
| Outlook | Nothing to turn on |

Outlook only says "You have new mail". Its website sends full notifications through web push, which Electron doesn't support, so Trifold uses the badge Outlook sets on new mail instead. With Focused Inbox on, mail in "Other" doesn't notify.

New mail also puts a red dot on the tray icon until you next open Trifold. It follows the notifications, so Gmail's need to be turned on.

## Keeping it up to date

Electron includes its own copy of Chromium, so security fixes only arrive when you update it. Do this every month or so:

```powershell
npm install --save-dev --save-exact electron@latest
npm test
npm run package
```

## Troubleshooting

`%APPDATA%\Trifold\trifold.log` records which site each tab is on, failed loads and notification events. It never contains message content.

Google doesn't officially support signing in from embedded browsers. Trifold identifies itself honestly as an Electron app, which works today. Don't change the user agent to imitate Chrome: that tends to get sign-in blocked.
