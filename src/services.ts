export type ServiceId = 'gmail' | 'outlook' | 'calendar';

export interface Service {
  id: ServiceId;
  name: string;
  url: string;
  /** The one host the service itself lives on. */
  host: string;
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
];
