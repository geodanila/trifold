import { contextBridge, ipcRenderer } from 'electron';

// Runs in the page itself, so it can't use anything from outside its own body.
// Toasts stay native; this tells Trifold which service was clicked, and fills in the parts
// of the notification APIs that Electron leaves out.
function hookNotifications(report: (event: string) => void, toastOnBadge: boolean) {
  const Native = window.Notification;
  const live = new Set<Notification>(); // keeps click handlers alive while a toast is up
  const fromRegistration = new WeakSet<Notification>();

  const Hooked: typeof Notification = new Proxy(Native, {
    construct(target, args, newTarget) {
      const toast: Notification = Reflect.construct(
        target,
        args,
        newTarget === Hooked ? target : newTarget,
      );
      live.add(toast);
      toast.addEventListener('click', () => report('clicked'));
      toast.addEventListener('close', () => live.delete(toast));
      toast.addEventListener('error', () => {
        live.delete(toast);
        report('failed');
      });
      report('shown');
      return toast;
    },
  });
  window.Notification = Hooked;

  if ('ServiceWorkerRegistration' in window) {
    // Electron shows nothing for this one...
    ServiceWorkerRegistration.prototype.showNotification = async (title, options = {}) => {
      // The Notification constructor rejects action buttons.
      const { actions, ...rest } = options as NotificationOptions & { actions?: unknown };
      report('redirected from showNotification');
      fromRegistration.add(new Hooked(title, rest));
    };
    // ...and never answers this one, which hangs any page that checks before showing.
    ServiceWorkerRegistration.prototype.getNotifications = async (filter = {}) => {
      return [...live].filter(
        (toast) => fromRegistration.has(toast) && (!filter.tag || toast.tag === filter.tag),
      );
    };
  }

  if (toastOnBadge) {
    Navigator.prototype.setAppBadge = async () => {
      report('redirected from setAppBadge');
      const options = { body: 'You have new mail', tag: 'trifold-new-mail', renotify: true };
      new Hooked('Outlook', options);
    };
  }
}

contextBridge.executeInMainWorld({
  func: hookNotifications,
  args: [
    (event: string) => ipcRenderer.send('notification', event),
    // Outlook only notifies through web push, which Electron doesn't have. It does set its app
    // badge when mail arrives and the inbox isn't in focus, so that becomes the toast.
    location.host === 'outlook.live.com',
  ],
});
