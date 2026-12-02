'use strict';

const { createServer } = require('node:http');
const { createApp } = require('./app');
const { openDatabase } = require('./db/connection');
const { createWalletService } = require('./wallet/service');

function createWalletServer(filename) {
  const { db, close } = openDatabase(filename);
  const wallet = createWalletService(db);
  const server = createServer(createApp(wallet));
  server.once('close', close);
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3000);
  const server = createWalletServer(process.env.WALLET_DB ?? 'wallet.sqlite');
  server.listen(port, () => console.log(`Wallet API listening on port ${server.address().port}`));
}

module.exports = { createWalletServer };
