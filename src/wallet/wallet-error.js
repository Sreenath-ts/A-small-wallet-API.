'use strict';

class WalletError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

module.exports = { WalletError };
