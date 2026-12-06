
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const QRCode = require('qrcode');

const generateTicketCode = () => {
  return `TKT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
};

const getQrSecret = () => {
  const secret = process.env.TICKET_QR_SECRET;

  if (!secret) {
    throw new Error('TICKET_QR_SECRET is not configured');
  }

  return secret;
};

const generateQrCodeDataUrl = async (qrToken) => {
  if (!qrToken || typeof qrToken !== 'string') {
    throw new Error('A valid QR token is required');
  }

  return QRCode.toDataURL(qrToken, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 300,
  });
};

/**
 * Creates a signed QR token and its QR image.
 * Call this after the ticket has been saved and has an ID.
 */
const createTicketQr = async (ticket) => {
  if (!ticket || !ticket._id || !ticket.ticketCode) {
    throw new Error('A saved ticket with an ID and ticket code is required');
  }

  const qrToken = jwt.sign(
    {
      ticketId: ticket._id.toString(),
      ticketCode: ticket.ticketCode,
      purpose: 'event-ticket',
    },
    getQrSecret(),
    { expiresIn: '365d' }
  );

  const qrCodeDataUrl = await generateQrCodeDataUrl(qrToken);

  return {
    qrToken,
    qrCodeDataUrl,
  };
};

/**
 * Verifies the signature and purpose of a ticket QR token.
 */
const verifyTicketQr = (token) => {
  if (!token || typeof token !== 'string') {
    throw new Error('A valid QR token is required');
  }

  const decoded = jwt.verify(token, getQrSecret());

  if (
    decoded.purpose !== 'event-ticket' ||
    !decoded.ticketId ||
    !decoded.ticketCode
  ) {
    throw new Error('Invalid ticket QR code');
  }

  return {
    ticketId: decoded.ticketId,
    ticketCode: decoded.ticketCode,
  };
};

module.exports = {
  generateTicketCode,
  createTicketQr,
  generateQrCodeDataUrl,
  verifyTicketQr,
};
