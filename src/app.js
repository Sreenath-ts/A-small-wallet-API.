'use strict';

const express = require('express');
const { handleError } = require('./http/error-handler');
const { createWalletRouter } = require('./http/wallet-routes');

function createApp(wallet) {
  const app = express();
  app.disable('x-powered-by');
  app.use(createWalletRouter(wallet));
  app.use((_request, response) => response.status(404).json({ error: 'Route not found' }));
  app.use(handleError);
  return app;
}

module.exports = { createApp };
