import { Menu, Tray, app } from 'electron';
import { join } from 'node:path';

/** Passed when Windows starts Trifold at sign-in, so it begins in the tray. */
export const HIDDEN_FLAG = '--hidden';

const loginItem = { path: process.execPath, args: [HIDDEN_FLAG] };

let tray: Tray | undefined; // a collected Tray disappears from the taskbar

export function createTray(open: () => void): void {
  tray = new Tray(join(__dirname, '../assets/trifold.ico'));
  tray.setToolTip(app.name);
  tray.on('click', open);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Trifold', click: open },
      { type: 'separator' },
      {
        label: 'Start with Windows',
        type: 'checkbox',
        // In development this would register the bare Electron binary.
        enabled: app.isPackaged,
        checked: app.isPackaged && app.getLoginItemSettings(loginItem).openAtLogin,
        click: (item) => app.setLoginItemSettings({ ...loginItem, openAtLogin: item.checked }),
      },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() },
    ]),
  );
}
