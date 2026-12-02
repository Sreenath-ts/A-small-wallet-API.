'use strict';

const express = require('express');
const { RequestError } = require('./request-error');

function validateAmount(amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new RequestError(400, 'amountPaise must be a positive safe integer');
  }
  return amount;
}

function idempotencyKey(request) {
  const key = request.get('Idempotency-Key');
  if (key !== undefined && (!key.trim() || key.length > 128 || key.includes(','))) {
    throw new RequestError(400, 'Provide one nonempty Idempotency-Key of at most 128 characters');
  }
  return key;
}

function requireObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new RequestError(400, 'Request body must be a JSON object');
  }
  return body;
}

function sendWrite(response, { status, response: body }) {
  response.status(status).type('json').send(body);
}

function createWalletRouter(wallet) {
  const router = express.Router({ caseSensitive: true, strict: true });
  const jsonBody = express.json({ limit: 16384, type: () => true });

  router.post('/accounts', (req, res) => {
    sendWrite(res, wallet.createAccount(idempotencyKey(req)));
  });

  router.get('/accounts/:id', (req, res) => {
    res.json(wallet.getAccount(req.params.id));
  });

  router.post('/accounts/:id/deposits', jsonBody, (req, res) => {
    const { amountPaise } = requireObject(req.body);
    const amount = validateAmount(amountPaise);
    sendWrite(res, wallet.deposit(req.params.id, amount, idempotencyKey(req)));
  });

  router.post('/transfers', jsonBody, (req, res) => {
    const { fromAccountId, toAccountId, amountPaise } = requireObject(req.body);
    const amount = validateAmount(amountPaise);
    if (typeof fromAccountId !== 'string' || !fromAccountId ||
        typeof toAccountId !== 'string' || !toAccountId || fromAccountId === toAccountId) {
      throw new RequestError(400, 'Provide two distinct account IDs');
    }
    sendWrite(res, wallet.transfer(fromAccountId, toAccountId, amount, idempotencyKey(req)));
  });

  return router;
}

module.exports = { createWalletRouter };
