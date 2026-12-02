'use strict';

const { integer, sqliteTable, text } = require('drizzle-orm/sqlite-core');

const accounts = sqliteTable('accounts', {
  id: text('id').primaryKey(),
  balancePaise: integer('balancePaise').notNull()
});

const idempotency = sqliteTable('idempotency', {
  key: text('key').primaryKey(),
  fingerprint: text('fingerprint').notNull(),
  status: integer('status').notNull(),
  response: text('response').notNull()
});

module.exports = { accounts, idempotency };
