function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found.` });
}

function errorHandler(err, req, res, next) {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload.' });
  }

  console.error(err);
  const status = err.statusCode || 500;
  return res.status(status).json({
    error: status === 500 ? 'Internal server error.' : err.message,
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
