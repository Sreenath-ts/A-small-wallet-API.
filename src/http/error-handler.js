'use strict';

const { RequestError } = require('./request-error');
const { WalletError } = require('../wallet/wallet-error');

const walletStatuses = {
  ACCOUNT_NOT_FOUND: 404,
  BALANCE_LIMIT: 409,
  IDEMPOTENCY_CONFLICT: 409,
  INSUFFICIENT_FUNDS: 409
};

function handleError(error, _request, response, next) {
  if (response.headersSent) return next(error);

  if (error instanceof RequestError) {
    return response.status(error.status).json({ error: error.message });
  }
  if (error instanceof WalletError && Object.hasOwn(walletStatuses, error.code)) {
    return response.status(walletStatuses[error.code]).json({ error: error.message });
  }
  if (error.status === 413) {
    return response.status(413).json({ error: 'Request body is too large' });
  }
  if (error.status === 400 || error.status === 415) {
    return response.status(error.status).json({ error: 'Request body or URL is invalid' });
  }

  console.error(error);
  response.status(500).json({ error: 'Internal server error' });
}

module.exports = { handleError };
