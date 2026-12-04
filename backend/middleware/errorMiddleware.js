
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  console.error('API Error:', err.message);

  const statusCode = Number.isInteger(err.statusCode)
    ? err.statusCode
    : 500;

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500
        ? 'Internal server error'
        : err.message,
  });
};

module.exports = { errorHandler };
