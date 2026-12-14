import { BrowserWindow, WebContentsView, session, shell, type WebContents } from 'electron';
import { join } from 'node:path';
import { addContextMenu } from './context-menu';
import { log } from './log';
import { isDocument, isServiceOrigin, isServicePage, route, signInInstead } from './routing';
import { services, type Service, type ServiceId } from './services';

const SIDEBAR_WIDTH = 76; // nav width in static/style.css
const RETRY_MS = 10_000;
const ERR_ABORTED = -3; // a cancelled navigation or a download, not a failure

const allowedPermissions = new Set(['notifications', 'clipboard-sanitized-write', 'fullscreen']);

/** Owns the service pages. They all stay loaded; switching only changes visibility. */
export class Views {
  private readonly views = new Map<ServiceId, WebContentsView>();
  active: ServiceId = 'gmail';

  constructor(
    private readonly window: BrowserWindow,
    private readonly onSelect: (id: ServiceId) => void,
    /** The document open in Drive, which comes back after a restart. */
    public lastDocument?: string,
  ) {
    this.restrictPermissions();
    this.closeEmptyDownloadPopups();

    for (const service of services) {
      const view = new WebContentsView({
        webPreferences: {
          preload: join(__dirname, 'preload-service.js'),
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          // Reminders and new-mail checks must keep running while hidden.
          backgroundThrottling: false,
        },
      });
      view.setVisible(false);
      window.contentView.addChildView(view);
      this.views.set(service.id, view);
      // Must come first, so guardNavigation doesn't also send the page to the browser.
      const signInWhenLeaving = (event: Electron.Event<{ url: string; isMainFrame: boolean }>) => {
        const signIn = event.isMainFrame && signInInstead(service, event.url);
        if (!signIn) return;
        event.preventDefault();
        void view.webContents.loadURL(signIn).catch(() => {});
      };
      view.webContents.on('will-navigate', signInWhenLeaving);
      view.webContents.on('will-redirect', signInWhenLeaving);
      this.guardNavigation(service, view.webContents);
      this.recoverFromFailures(service, view.webContents);
      view.webContents.on('did-navigate', (_event, url) => {
        const { host } = new URL(url);
        log(`${service.id}: at ${host}`);
        if (host === service.host) this.loadWaiting(service);
        this.rememberDocument(service, url);
      });
      // Sheets puts the selected sheet in the address without loading a new page.
      view.webContents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
        if (isMainFrame) this.rememberDocument(service, url);
      });
    }
    for (const service of services) this.load(service);

    window.on('resize', () => this.layout());
    window.on('focus', () => this.view(this.active).webContents.focus());
    this.layout();
  }

  /** Picked by the user. Picking Drive again leaves the open document for the file list. */
  choose(id: ServiceId): void {
    const service = services.find((s) => s.id === id)!;
    const leaveDocument =
      id === this.active && service.documentHost && this.isSignedIn(service) && !this.isHome(service);
    this.select(id, leaveDocument ? service.url : undefined);
  }

  select(id: ServiceId, url?: string): void {
    this.active = id;
    for (const [other, view] of this.views) view.setVisible(other === id);
    if (url) this.load(services.find((s) => s.id === id)!, url);
    this.view(id).webContents.focus();
    this.onSelect(id);
  }

  /** Goes back to the service's start page if it has wandered off, else reloads in place. */
  reload(): void {
    const service = services.find((s) => s.id === this.active)!;
    if (this.isSignedIn(service)) this.view(service.id).webContents.reload();
    else this.load(service);
  }

  serviceOf(contents: WebContents): ServiceId | undefined {
    for (const [id, view] of this.views) if (view.webContents === contents) return id;
    return undefined;
  }

  private view(id: ServiceId): WebContentsView {
    return this.views.get(id)!;
  }

  /** Opens a page of the service, or a "sign in first" note if it must wait for another one. */
  private load(service: Service, url = this.startUrl(service)): void {
    const { webContents } = this.view(service.id);
    const first = services.find((s) => s.id === service.signsInWith);
    const loading =
      first && !this.isSignedIn(first)
        ? webContents.loadFile(join(__dirname, '../static/waiting.html'))
        : webContents.loadURL(url);
    void loading.catch(() => {});
  }

  /** Loads the services that were waiting for this one to sign in. */
  private loadWaiting(signedIn: Service): void {
    for (const service of services) {
      if (service.signsInWith === signedIn.id && !this.isSignedIn(service)) this.load(service);
    }
  }

  /** A signed-out service never stays on its own host; it moves on to a sign-in page. */
  private isSignedIn(service: Service): boolean {
    return isServicePage(service, this.view(service.id).webContents.getURL());
  }

  /** True on the service's own pages, such as a Drive folder, but not in a document. */
  private isHome(service: Service): boolean {
    const url = this.view(service.id).webContents.getURL();
    return URL.canParse(url) && new URL(url).host === service.host && !isDocument(url);
  }

  private startUrl(service: Service): string {
    return (service.documentHost && this.lastDocument) || service.url;
  }

  /** Sign-in and "sign in first" pages don't count as leaving the document. */
  private rememberDocument(service: Service, url: string): void {
    if (!service.documentHost || !isServicePage(service, url)) return;
    this.lastDocument = isDocument(url) ? url : undefined;
  }

  private layout(): void {
    const { width, height } = this.window.getContentBounds();
    const bounds = { x: SIDEBAR_WIDTH, y: 0, width: Math.max(0, width - SIDEBAR_WIDTH), height };
    for (const view of this.views.values()) view.setBounds(bounds);
  }

  /** Keeps trying after a failed load (e.g. no network yet) or a crashed page. */
  private recoverFromFailures(service: Service, contents: WebContents): void {
    let retry: NodeJS.Timeout | undefined;
    const retrySoon = () => {
      clearTimeout(retry);
      retry = setTimeout(() => {
        if (!contents.isDestroyed()) this.load(service);
      }, RETRY_MS);
    };
    contents.on('did-navigate', () => clearTimeout(retry));
    contents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
      if (!isMainFrame || code === ERR_ABORTED) return;
      log(`${service.id}: load failed, ${description}`);
      retrySoon();
    });
    contents.on('render-process-gone', (_event, { reason }) => {
      if (reason === 'clean-exit') return;
      log(`${service.id}: page stopped, ${reason}`);
      retrySoon();
    });
  }

  /** A download opened in a pop-up leaves a blank window behind once it finishes. */
  private closeEmptyDownloadPopups(): void {
    session.defaultSession.on('will-download', (_event, item, contents) => {
      item.once('done', () => {
        if (!contents || contents.isDestroyed() || this.serviceOf(contents)) return;
        const url = contents.getURL();
        if (url === '' || url === 'about:blank') BrowserWindow.fromWebContents(contents)?.close();
      });
    });
  }

  private guardNavigation(service: Service, contents: WebContents): void {
    addContextMenu(contents);

    // Returns true when the URL belongs in the page or pop-up that asked for it.
    const handle = (url: string): boolean => {
      const decision = route(service, url);
      if (decision.action === 'switch') this.select(decision.service, url);
      if (decision.action === 'external') void shell.openExternal(url);
      return decision.action === 'stay';
    };

    // Drive opens documents in pop-ups; they belong in its tab.
    const openInTab = (url: string): boolean => {
      if (!service.documentHost || !isDocument(url)) return false;
      this.select(service.id, url);
      return true;
    };

    // will-navigate doesn't fire for server redirects, so sign-in chains run untouched.
    contents.on('will-navigate', (event) => {
      if (event.defaultPrevented) return;
      const isPopup = contents !== this.view(service.id).webContents;
      if ((isPopup && openInTab(event.url)) || !handle(event.url)) event.preventDefault();
    });

    contents.setWindowOpenHandler(({ url }) =>
      !openInTab(url) && handle(url)
        ? { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true } }
        : { action: 'deny' },
    );

    contents.on('did-create-window', (popup) => {
      this.guardNavigation(service, popup.webContents);
      // A blank pop-up whose link went elsewhere would otherwise be left behind empty.
      popup.webContents.on('will-navigate', (event) => {
        const current = popup.webContents.getURL();
        if (event.defaultPrevented && (current === '' || current === 'about:blank')) popup.close();
      });
    });
  }

  private restrictPermissions(): void {
    session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) =>
      callback(allowedPermissions.has(permission) && isServiceOrigin(details.requestingUrl)),
    );
    session.defaultSession.setPermissionCheckHandler(
      (_contents, permission, requestingOrigin) =>
        allowedPermissions.has(permission) && isServiceOrigin(requestingOrigin),
    );
  }
}
