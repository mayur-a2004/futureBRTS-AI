// The contact details a site publishes: read from the page (structured data, mailto/tel links, text),
// each with the page it was found on; robots.txt is obeyed; nothing is invented when a site has none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sc = require('../dist/shared/services/leads/siteContacts.js');

const pages = {
  'https://shop.example.in/robots.txt': { type: 'text/plain', body: 'User-agent: *\nDisallow: /private\n' },
  'https://shop.example.in/': {
    type: 'text/html',
    body: `<html><head><title>Asha Stationers</title>
      <script type="application/ld+json">{"@type":"LocalBusiness","name":"Asha Stationers","telephone":"+91 98250 12345",
        "address":{"streetAddress":"12 MG Road","addressLocality":"Rajkot","postalCode":"360001"},"sameAs":["https://www.instagram.com/asha.stationers"]}</script>
      </head><body><a href="/contact-us">Contact</a><a href="/private/admin">x</a><img src="logo@2x.png"></body></html>`,
  },
  'https://shop.example.in/contact-us': {
    type: 'text/html',
    body: `<body><a href="mailto:sales@ashastationers.in">Mail us</a> Call 0281-2456789 or 98250 12345.
      <footer>info@ashastationers.in</footer></body>`,
  },
  'https://empty.example.in/robots.txt': { type: 'text/plain', body: '' },
  'https://empty.example.in/': { type: 'text/html', body: '<body><h1>Welcome</h1><p>Price 1250 only.</p></body>' },
  'https://closed.example.in/robots.txt': { type: 'text/plain', body: 'User-agent: *\nDisallow: /\n' },
};
const fetcher = async (url) => {
  const p = pages[url];
  if (!p) throw new Error('the site answered 404');
  return { url, body: p.body, type: p.type };
};

test('the contacts a site publishes are read, each with its page', async () => {
  const r = await sc.readSite('https://shop.example.in/', fetcher);
  assert.equal(r.name.value, 'Asha Stationers');
  assert.deepEqual(r.phones.map(p => p.value).sort(), ['+919825012345', '0281-2456789'.replace(/-/g, '')].sort());
  assert.deepEqual(r.emails.map(e => e.value).sort(), ['info@ashastationers.in', 'sales@ashastationers.in']);
  assert.equal(r.emails.find(e => e.value === 'sales@ashastationers.in').page, 'https://shop.example.in/contact-us');
  assert.equal(r.phones.find(p => p.value === '+919825012345').page, 'https://shop.example.in/');
  assert.ok(r.addresses[0].value.includes('Rajkot'));
  assert.deepEqual(r.socials.map(s => s.value), ['https://www.instagram.com/asha.stationers']);
  assert.ok(!r.emails.some(e => /logo/.test(e.value)));
  assert.ok(!r.pagesRead.some(p => p.includes('/private')));
});

test('a site with no contact details gives none (no guessed number)', async () => {
  const r = await sc.readSite('https://empty.example.in/', fetcher);
  assert.equal(r.emails.length, 0);
  assert.equal(r.phones.length, 0);
  assert.equal(r.name, null);
  assert.match(sc.contactsAsText(r), /Emails: not found on the site/);
});

test('robots.txt that closes the site is obeyed', async () => {
  const r = await sc.readSite('https://closed.example.in/', fetcher);
  assert.equal(r.pagesRead.length, 0);
  assert.deepEqual(r.blockedByRobots, ['https://closed.example.in/']);
});

test('phone numbers are only kept in a real written form', () => {
  assert.equal(sc.normalisePhone('098250 12345'), '+919825012345');
  assert.equal(sc.normalisePhone('+91-98250-12345'), '+919825012345');
  assert.equal(sc.normalisePhone('12345'), '');
  assert.equal(sc.normalisePhone('5825012345'), '');
  assert.deepEqual(sc.robotsRules('User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /tmp\n'), ['/tmp']);
  assert.equal(sc.robotsAllows(['/tmp'], '/tmp/x'), false);
  assert.equal(sc.robotsAllows(['/tmp'], '/about'), true);
});
