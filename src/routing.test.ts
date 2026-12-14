import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDocument, isServiceOrigin, route, signInInstead } from './routing';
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

test('Drive keeps its documents and downloads, but links from other services do not touch it', () => {
  const sheet = 'https://docs.google.com/spreadsheets/d/abc/edit?gid=0#gid=0';
  const folder = 'https://drive.google.com/drive/folders/abc';
  for (const url of [sheet, folder, 'blob:https://docs.google.com/1234', 'https://drive.usercontent.google.com/download?id=abc']) {
    assert.deepEqual(from('drive', url), { action: 'stay' }, url);
  }
  for (const id of ['gmail', 'calendar', 'outlook'] as const) {
    assert.deepEqual(from(id, sheet), { action: 'external' });
    assert.deepEqual(from(id, folder), { action: 'external' });
  }
  assert.deepEqual(from('drive', 'https://mail.google.com/mail/u/0/'), { action: 'switch', service: 'gmail' });
});

test('documents are told apart from lists, exports and lookalikes', () => {
  for (const url of [
    'https://docs.google.com/spreadsheets/d/abc/edit?gid=5#gid=5',
    'https://docs.google.com/spreadsheets/u/0/d/abc/edit',
    'https://docs.google.com/a/example.com/document/d/abc/view',
    'https://docs.google.com/document/d/abc',
    'https://docs.google.com/spreadsheets/create?usp=drive_web',
    'https://drive.google.com/file/d/abc/view',
  ]) {
    assert.equal(isDocument(url), true, url);
  }
  for (const url of [
    'https://docs.google.com/spreadsheets/d/abc/export?format=xlsx',
    'https://docs.google.com/spreadsheets/d/abc/pdf',
    'https://docs.google.com/spreadsheets/u/0/',
    'https://drive.google.com/drive/u/0/my-drive',
    'http://docs.google.com/document/d/abc/edit',
    'https://docs.google.com.evil.com/document/d/abc/edit',
    'nonsense',
  ]) {
    assert.equal(isDocument(url), false, url);
  }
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
  assert.equal(isServiceOrigin('https://docs.google.com'), true);
  assert.equal(isServiceOrigin('https://accounts.google.com'), false);
  assert.equal(isServiceOrigin('https://drive.usercontent.google.com'), false);
  assert.equal(isServiceOrigin('http://mail.google.com'), false);
  assert.equal(isServiceOrigin(''), false);
});
