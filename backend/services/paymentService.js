
const crypto = require('node:crypto');

/**
 * Simulates payment processing.
 * This is for development only, not a real payment gateway.
 */
const processMockPayment = async ({
  bookingReference,
  amount,
  paymentMethod = 'mock',
  simulateFailure = false,
}) => {
  if (!bookingReference || !Number.isFinite(amount) || amount < 0) {
    throw new Error('Invalid payment details');
  }

  if (simulateFailure) {
    return {
      success: false,
      paymentStatus: 'failed',
      paymentReference: null,
      message: 'Mock payment was declined',
    };
  }

  return {
    success: true,
    paymentStatus: 'succeeded',
    paymentReference: `PAY-${crypto.randomUUID()}`,
    paymentMethod,
    amount,
    currency: 'INR',
    message: 'Mock payment completed successfully',
  };
};

module.exports = { processMockPayment };
