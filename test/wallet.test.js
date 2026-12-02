'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { mkdtemp, rm, rmdir } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { createWalletServer } = require('../src/server');

async function start(t, filename = ':memory:') {
  const server = createWalletServer(filename);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const close = () => server.listening ? new Promise((resolve) => server.close(resolve)) : undefined;
  t.after(close);
  const base = `http://127.0.0.1:${server.address().port}`;
  async function call(method, path, body, key, contentType = 'application/json') {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = contentType;
    if (key !== undefined) headers['Idempotency-Key'] = key;
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  return {
    close, call,
    async create(key) {
      const result = await call('POST', '/accounts', undefined, key);
      assert.equal(result.status, 201);
      assert.equal(result.body.balancePaise, 0);
      return result.body.id;
    },
    async balance(id) {
      const result = await call('GET', `/accounts/${id}`);
      assert.equal(result.status, 200);
      return result.body.balancePaise;
    },
    deposit(id, amountPaise, key) {
      return call('POST', `/accounts/${id}/deposits`, { amountPaise }, key);
    },
    transfer(fromAccountId, toAccountId, amountPaise, key) {
      return call('POST', '/transfers', { fromAccountId, toAccountId, amountPaise }, key);
    }
  };
}

test('a transfer debits the source and credits the destination', async (t) => {
  const api = await start(t);
  const from = await api.create();
  const to = await api.create();
  assert.equal((await api.deposit(from, 100)).status, 200);
  assert.equal((await api.transfer(from, to, 40)).status, 200);
  assert.equal(await api.balance(from), 60);
  assert.equal(await api.balance(to), 40);
});

test('a deposit rejects JSON sent as plain text', async (t) => {
  const api = await start(t);
  const id = await api.create();
  const result = await api.call(
    'POST', `/accounts/${id}/deposits`, { amountPaise: 100 }, undefined, 'text/plain'
  );
  assert.equal(result.status, 400);
  assert.equal(await api.balance(id), 0);
});

test('refused transfers leave both balances intact', async (t) => {
  const api = await start(t);
  const from = await api.create();
  const to = await api.create();
  assert.equal((await api.deposit(from, 10)).status, 200);
  assert.deepEqual(await api.transfer(from, to, 11), {
    status: 409, body: { error: 'Insufficient funds' }
  });
  assert.equal(await api.balance(from), 10);
  assert.equal(await api.balance(to), 0);

  assert.equal((await api.deposit(to, Number.MAX_SAFE_INTEGER)).status, 200);
  assert.equal((await api.transfer(from, to, 1)).status, 409);
  assert.equal(await api.balance(from), 10);
  assert.equal(await api.balance(to), Number.MAX_SAFE_INTEGER);
});

test('concurrent transfers conserve money and cannot overdraw an account', async (t) => {
  const api = await start(t);
  const from = await api.create();
  const recipients = await Promise.all(Array.from({ length: 10 }, () => api.create()));
  assert.equal((await api.deposit(from, 100)).status, 200);
  const results = await Promise.all(recipients.map((to) => api.transfer(from, to, 20)));
  assert.deepEqual(results.map(({ status }) => status).sort(), [
    200, 200, 200, 200, 200, 409, 409, 409, 409, 409
  ]);
  const balances = await Promise.all([from, ...recipients].map((id) => api.balance(id)));
  assert.equal(balances[0], 0);
  assert.equal(balances.reduce((total, balance) => total + balance, 0), 100);
  assert.deepEqual(balances.slice(1), results.map(({ status }) => status === 200 ? 20 : 0));
});

test('idempotent writes and balances persist across a restart', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'paise-wallet-'));
  const filename = join(directory, 'wallet.sqlite');
  let first;
  let restarted;
  try {
    first = await start(t, filename);
    const from = await first.create('create-source');
    const to = await first.create();
    const deposits = await Promise.all([
      first.deposit(from, 100, 'deposit'),
      first.deposit(from, 100, 'deposit')
    ]);
    assert.deepEqual(deposits[0], { status: 200, body: { id: from, balancePaise: 100 } });
    assert.deepEqual(deposits[0], deposits[1]);
    const transfer = await first.transfer(from, to, 40, 'transfer');
    assert.equal(transfer.status, 200);
    await first.close();

    restarted = await start(t, filename);
    assert.equal(await restarted.create('create-source'), from);
    assert.deepEqual(await restarted.transfer(from, to, 40, 'transfer'), transfer);
    assert.equal((await restarted.transfer(from, to, 41, 'transfer')).status, 409);
    assert.equal(await restarted.balance(from), 60);
    assert.equal(await restarted.balance(to), 40);
  } finally {
    await restarted?.close();
    await first?.close();
    await rm(filename, { force: true });
    await rmdir(directory);
  }
});
