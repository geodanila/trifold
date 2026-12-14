import { BrowserWindow, Menu, Notification, app, ipcMain, screen, shell } from 'electron';
import { join } from 'node:path';
import { log, trimLog } from './log';
import { services, type ServiceId } from './services';
import { loadSettings, saveSettings } from './settings';
import { HIDDEN_FLAG, createTray, setTrayNewMail } from './tray';
import { Views } from './views';

// Windows only shows toasts for apps whose Start menu shortcut carries both of these.
// Development runs need their own ID: Electron makes an "Electron" shortcut for them, and sharing
// the ID would give the real app that shortcut's name and icon in the taskbar.
const APP_ID = app.isPackaged ? 'io.github.geodanila.trifold' : 'io.github.geodanila.trifold.dev';
const TOAST_ACTIVATOR = '{6F0C5C1E-3B0B-4E0B-9B57-2D1B5A9A7C34}';

// Windows can't read inside app.asar, so packaging also puts a copy next to it. A file of its
// own also avoids the stale icons Windows caches for a rebuilt .exe.
const ICON = app.isPackaged
  ? join(process.resourcesPath, 'trifold.ico')
  : join(__dirname, '../assets/trifold.ico');

let window: BrowserWindow | undefined;
let quitting = false;

function showWindow(): void {
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function ensureShortcut(): void {
  const path = join(app.getPath('appData'), 'Microsoft/Windows/Start Menu/Programs/Trifold.lnk');
  const written = shell.writeShortcutLink(path, 'create', {
    target: process.execPath,
    description: app.name,
    icon: ICON,
    iconIndex: 0,
    appUserModelId: APP_ID,
    toastActivatorClsid: TOAST_ACTIVATOR,
  });
  if (!written) log('could not write the Start menu shortcut; toasts may not appear');
}

/** Saved bounds are only usable while the monitor they were on is still there. */
function isOnScreen({ x, y, width, height }: Electron.Rectangle): boolean {
  return screen.getAllDisplays().some(({ workArea: area }) => {
    const visibleWidth = Math.min(x + width, area.x + area.width) - Math.max(x, area.x);
    const titleBarVisible = y >= area.y && y < area.y + area.height - 50;
    return visibleWidth >= 100 && titleBarVisible && height > 0;
  });
}

function createWindow(): void {
  const settings = loadSettings();
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    ...(settings.bounds && isOnScreen(settings.bounds) ? settings.bounds : {}),
    minWidth: 800,
    minHeight: 500,
    title: app.name,
    icon: ICON,
    show: false,
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, 'preload-shell.js') },
  });
  window = win;

  const views = new Views(
    win,
    (id) => win.webContents.send('active', id),
    settings.lastDocument,
  );
  if (settings.lastService) views.active = settings.lastService;

  if (settings.maximized) win.once('show', () => win.maximize());
  if (!process.argv.includes(HIDDEN_FLAG)) win.show();

  const save = () =>
    saveSettings({
      bounds: win.getNormalBounds(),
      maximized: win.isMaximized(),
      lastService: views.active,
      lastDocument: views.lastDocument,
    });

  win.on('focus', () => setTrayNewMail(false));

  // Closing only hides: the pages have to stay loaded for notifications to arrive.
  win.on('close', (event) => {
    save();
    if (quitting) return;
    event.preventDefault();
    win.hide();
  });
  win.on('query-session-end', () => {
    quitting = true; // never hold up a Windows shutdown
    save();
  });

  ipcMain.on('select', (event, id: ServiceId) => {
    if (event.sender === win.webContents && services.some((s) => s.id === id)) views.choose(id);
  });
  ipcMain.on('notification', (event, what: unknown) => {
    const id = views.serviceOf(event.sender);
    if (!id) return;
    log(`${id}: notification ${String(what).slice(0, 40)}`);
    if (what === 'shown' && (id === 'gmail' || id === 'outlook') && !win.isFocused()) setTrayNewMail(true);
    if (what === 'clicked') {
      showWindow();
      views.select(id);
    }
  });

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: '&Go',
        submenu: [
          ...services.map((service, index) => ({
            label: service.name,
            accelerator: `Ctrl+${index + 1}`,
            click: () => views.choose(service.id),
          })),
          { type: 'separator' as const },
          { label: 'Reload', accelerator: 'Ctrl+R', click: () => views.reload() },
          { role: 'quit' as const },
        ],
      },
    ]),
  );

  void win
    .loadFile(join(__dirname, '../static/index.html'))
    .then(() => views.select(views.active));
}

if (app.requestSingleInstanceLock()) {
  trimLog();
  app.setToastActivatorCLSID(TOAST_ACTIVATOR);
  app.setAppUserModelId(APP_ID);
  app.on('second-instance', showWindow);
  app.on('before-quit', () => (quitting = true));
  app.on('window-all-closed', () => app.quit());

  void app.whenReady().then(() => {
    if (app.isPackaged) ensureShortcut();
    createWindow();
    createTray(showWindow);
    // Also covers toasts clicked in the notification centre after the page let go of them.
    Notification.handleActivation(showWindow);
  });
} else {
  app.quit();
}
