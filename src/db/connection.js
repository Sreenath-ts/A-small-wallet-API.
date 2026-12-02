'use strict';

const Database = require('better-sqlite3');
const { drizzle } = require('drizzle-orm/better-sqlite3');

function openDatabase(filename) {
  const connection = new Database(filename, { timeout: 5000 });
  try {
    // The original tables also work as the bootstrap schema for new databases.
    connection.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        balancePaise INTEGER NOT NULL CHECK (balancePaise BETWEEN 0 AND 9007199254740991)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS idempotency (
        key TEXT PRIMARY KEY,
        fingerprint TEXT NOT NULL,
        status INTEGER NOT NULL,
        response TEXT NOT NULL
      ) STRICT;
    `);
    return { db: drizzle(connection), close: () => connection.close() };
  } catch (error) {
    connection.close();
    throw error;
  }
}

module.exports = { openDatabase };
