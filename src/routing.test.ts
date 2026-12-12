import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isServiceOrigin, route, signInInstead } from './routing';
import { services, type ServiceId } from './services';

const from = (id: ServiceId, url: string) => route(services.find((s) => s.id === id)!, url);

test('a service and its sign-in pages stay in the app', () => {
  assert.deepEqual(from('gmail', 'https://mail.google.com/mail/u/0/?view=cm'), { action: 'stay' });
  assert.deepEqual(from('gmail', 'https://accounts.google.com/v3/signin'), { action: 'stay' });
  assert.deepEqual(from('outlook', 'https://login.live.com/oauth20'), { action: 'stay' });
  assert.deepEqual(from('gmail', 'about:blank'), { action: 'stay' });
  assert.deepEqual(from('gmail', 'blob:https://mail.google.com/1234'), { action: 'stay' });
  assert.deepEqual(from('gmail', 'blob:https://evil.com/1234'), { action: 'block' });
});

test('links to another service switch tabs', () => {
  assert.deepEqual(from('gmail', 'https://calendar.google.com/calendar/event?eid=x'), {
    action: 'switch',
    service: 'calendar',
  });
});

test('everything else opens in the browser', () => {
  for (const url of [
    'https://example.com/',
    'http://example.com/',
    'mailto:a@example.com',
    'https://www.google.com/url?q=https://example.com',
    'https://login.live.com/',
  ]) {
    assert.deepEqual(from('gmail', url), { action: 'external' }, url);
  }
});

test('lookalike and insecure hosts never stay in the app', () => {
  for (const url of [
    'https://mail.google.com.evil.com/',
    'https://evil.com/mail.google.com',
    'https://mail.google.com@evil.com/',
    'https://evilmail.google.com/',
    'https://mail.google.com:8443/',
    'http://mail.google.com/',
  ]) {
    assert.deepEqual(from('gmail', url), { action: 'external' }, url);
  }
});

test('dangerous protocols and junk are blocked', () => {
  for (const url of ['file:///C:/Windows/System32/calc.exe', 'ms-settings:', 'javascript:alert(1)', 'data:text/html,x', 'nonsense']) {
    assert.deepEqual(from('gmail', url), { action: 'block' }, url);
  }
});

test('signed-out services go to sign-in instead of their marketing page', () => {
  const outlook = services.find((s) => s.id === 'outlook')!;
  const landing = 'https://www.microsoft.com/en-us/microsoft-365/outlook/x?deeplink=%2Fmail%2F0%2F&sdf=0';
  assert.equal(signInInstead(outlook, landing), outlook.signedOut.signInUrl);
  assert.equal(signInInstead(outlook, 'https://www.microsoft.com/en-us/'), undefined);
  const gmail = services.find((s) => s.id === 'gmail')!;
  assert.equal(signInInstead(gmail, landing), undefined);
  assert.equal(
    signInInstead(gmail, 'https://workspace.google.com/intl/en-US/gmail/'),
    gmail.signedOut.signInUrl,
  );
});

test('only the services get permissions', () => {
  assert.equal(isServiceOrigin('https://mail.google.com/'), true);
  assert.equal(isServiceOrigin('https://outlook.live.com'), true);
  assert.equal(isServiceOrigin('https://accounts.google.com'), false);
  assert.equal(isServiceOrigin('http://mail.google.com'), false);
  assert.equal(isServiceOrigin(''), false);
});
