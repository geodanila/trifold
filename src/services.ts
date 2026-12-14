export type ServiceId = 'gmail' | 'outlook' | 'calendar' | 'drive';

export interface Service {
  id: ServiceId;
  name: string;
  url: string;
  /** The host the service itself lives on. */
  host: string;
  /** Where it opens its documents, if that is elsewhere. They replace the page in its tab. */
  documentHost?: string;
  /** Where its downloads come from, if that is elsewhere. */
  downloadHost?: string;
  /** Links to it from other services go to the browser, so they can't replace an open document. */
  linksOpenInBrowser?: boolean;
  /** Hosts its sign-in flow passes through. */
  signInHosts: readonly string[];
  /** Signed out, each service sends itself to a marketing page; Trifold signs in instead. */
  /**
   * The service whose sign-in this one shares, and has to wait for. Two Google sign-in pages
   * loading at once overwrite each other's session cookie, and submitting one fails with a 400.
   */
  signsInWith?: ServiceId;
  signedOut: { redirectsTo: (url: URL) => boolean; signInUrl: string };
}

const google = ['accounts.google.com', 'accounts.youtube.com', 'gds.google.com'];
const googleSignedOut = (service: string, url: string): Service['signedOut'] => ({
  redirectsTo: (target) => target.host === 'workspace.google.com',
  signInUrl: `https://accounts.google.com/ServiceLogin?service=${service}&continue=${encodeURIComponent(url)}`,
});

const microsoft = [
  'login.live.com',
  'login.microsoftonline.com',
  'login.microsoft.com',
  'account.live.com',
  'signup.live.com',
];

export const services: readonly Service[] = [
  {
    id: 'gmail',
    name: 'Gmail',
    url: 'https://mail.google.com/mail/u/0/',
    host: 'mail.google.com',
    signInHosts: google,
    signedOut: googleSignedOut('mail', 'https://mail.google.com/mail/u/0/'),
  },
  {
    id: 'outlook',
    name: 'Outlook',
    url: 'https://outlook.live.com/mail/0/',
    host: 'outlook.live.com',
    signInHosts: microsoft,
    signedOut: {
      redirectsTo: (url) => url.host === 'www.microsoft.com' && url.searchParams.has('deeplink'),
      // Not the normal start URL: this one asks for an account on every launch.
      signInUrl: 'https://outlook.live.com/mail/0/?prompt=select_account',
    },
  },
  {
    id: 'calendar',
    name: 'Calendar',
    url: 'https://calendar.google.com/calendar/u/0/r',
    host: 'calendar.google.com',
    signsInWith: 'gmail',
    signInHosts: google,
    signedOut: googleSignedOut('cl', 'https://calendar.google.com/calendar/u/0/r'),
  },
  {
    id: 'drive',
    name: 'Drive',
    url: 'https://drive.google.com/drive/u/0/my-drive',
    host: 'drive.google.com',
    documentHost: 'docs.google.com',
    downloadHost: 'drive.usercontent.google.com',
    linksOpenInBrowser: true,
    signsInWith: 'gmail',
    signInHosts: google,
    signedOut: googleSignedOut('wise', 'https://drive.google.com/drive/u/0/my-drive'),
  },
];

/** True when `host` is the service itself or its documents, rather than e.g. its sign-in. */
export function isHostOf(service: Service, host: string): boolean {
  return host === service.host || (host !== '' && host === service.documentHost);
}
