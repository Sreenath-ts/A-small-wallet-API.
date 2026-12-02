'use strict';

const { randomUUID } = require('node:crypto');
const { and, eq, gte, lte, sql } = require('drizzle-orm');
const { accounts, idempotency } = require('../db/schema');
const { WalletError } = require('./wallet-error');

function getAccount(db, id) {
  const account = db.select().from(accounts).where(eq(accounts.id, id)).get();
  if (!account) throw new WalletError('ACCOUNT_NOT_FOUND', 'Account not found');
  return account;
}

function addFunds(db, id, amount) {
  const result = db.update(accounts)
    .set({ balancePaise: sql`${accounts.balancePaise} + ${amount}` })
    .where(and(eq(accounts.id, id), lte(accounts.balancePaise, Number.MAX_SAFE_INTEGER - amount)))
    .run();
  if (!result.changes) throw new WalletError('BALANCE_LIMIT', 'Balance limit exceeded');
}

function createWalletService(db) {
  function write(key, fingerprint, status, operation) {
    return db.transaction((tx) => {
      if (key !== undefined) {
        const previous = tx.select().from(idempotency).where(eq(idempotency.key, key)).get();
        if (previous) {
          if (previous.fingerprint !== fingerprint) {
            throw new WalletError('IDEMPOTENCY_CONFLICT', 'Idempotency key already used for a different request');
          }
          return previous;
        }
      }
      const response = JSON.stringify(operation(tx));
      if (key !== undefined) {
        tx.insert(idempotency).values({ key, fingerprint, status, response }).run();
      }
      return { status, response };
    }, { behavior: 'immediate' });
  }

  return {
    getAccount: (id) => getAccount(db, id),
    createAccount(key) {
      return write(key, '/accounts', 201, (tx) => {
        const account = { id: randomUUID(), balancePaise: 0 };
        tx.insert(accounts).values(account).run();
        return account;
      });
    },
    deposit(id, amount, key) {
      return write(key, JSON.stringify([`/accounts/${id}/deposits`, amount]), 200, (tx) => {
        getAccount(tx, id);
        addFunds(tx, id, amount);
        return getAccount(tx, id);
      });
    },
    transfer(from, to, amount, key) {
      return write(key, JSON.stringify(['/transfers', from, to, amount]), 200, (tx) => {
        getAccount(tx, from);
        getAccount(tx, to);
        const debit = tx.update(accounts)
          .set({ balancePaise: sql`${accounts.balancePaise} - ${amount}` })
          .where(and(eq(accounts.id, from), gte(accounts.balancePaise, amount)))
          .run();
        if (!debit.changes) throw new WalletError('INSUFFICIENT_FUNDS', 'Insufficient funds');
        addFunds(tx, to, amount);
        return { from: getAccount(tx, from), to: getAccount(tx, to) };
      });
    }
  };
}

module.exports = { createWalletService };
