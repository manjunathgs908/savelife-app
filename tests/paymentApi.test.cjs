const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
// Test the actual dependency-free API helper without adding a test runner or
// React Native packages. Replace only the import/export syntax for the VM.
const source = fs.readFileSync(require('node:path').join(__dirname, '../src/utils/paymentApi.js'), 'utf8')
  .replace("import storage from './storage';", '')
  .replace('export const loadTrips', 'const loadTrips')
  .replace('export async function createPaymentLink', 'async function createPaymentLink');
function setup(fetch, token = 'session') {
  const context = { storage: { getItem: async () => token }, fetch, AbortController, setTimeout, clearTimeout };
  vm.createContext(context);
  vm.runInContext(`${source}\nglobalThis.api = {loadTrips, createPaymentLink};`, context);
  return context.api;
}
test('history sends customer JWT, never a caller-supplied phone', async () => {
  let seen;
  const api = setup(async (url, options) => { seen = { url, options }; return { ok: true, json: async () => ({ success: true, trips: [] }) }; });
  await api.loadTrips(2);
  assert.equal(seen.url, 'https://api.savelife.health/api/trips/customer-history?page=2');
  assert.equal(seen.options.headers.Authorization, 'Bearer session');
});
test('missing session never calls API', async () => {
  const api = setup(async () => assert.fail('Unexpected API call'), null);
  await assert.rejects(api.loadTrips(), /sign in/);
});
test('link uses POST without an amount and returns verified Razorpay URL', async () => {
  const api = setup(async (url, options) => {
    assert.equal(options.method, 'POST'); assert.equal(options.body, undefined);
    assert.ok(url.endsWith('/trip1/payment/link'));
    return { ok: true, json: async () => ({ success: true, url: 'https://rzp.io/rzp/test' }) };
  });
  assert.equal(await api.createPaymentLink('trip1'), 'https://rzp.io/rzp/test');
});
test('payment API refuses deceptive or non-HTTPS checkout URLs', async () => {
  for (const url of ['http://rzp.io/test', 'https://rzp.io.evil.test/x', 'javascript:alert(1)', 'https://rzp.io@evil.test/x']) {
    const api = setup(async () => ({ ok: true, json: async () => ({ success: true, url }) }));
    await assert.rejects(api.createPaymentLink('trip1'), /secure payment/);
  }
});
test('server refusals, HTML errors, and network failures are surfaced', async () => {
  await assert.rejects(setup(async () => ({ ok: false, json: async () => ({ success: false, message: 'Please sign in again.' }) })).loadTrips(), /sign in/);
  await assert.rejects(setup(async () => ({ ok: false, json: async () => { throw new Error('HTML'); } })).loadTrips(), /Could not load/);
  await assert.rejects(setup(async () => { throw new Error('Network unavailable'); }).loadTrips(), /Network unavailable/);
});
test('aborted request explains refresh before retry', async () => {
  await assert.rejects(setup(async () => { const err = new Error(); err.name = 'AbortError'; throw err; }).createPaymentLink('trip1'), /Refresh/);
});
