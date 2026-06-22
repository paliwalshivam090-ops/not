// middleware/requireAuth.js
module.exports = function requireAuth(req, res, next) {
  if (req.session && req.session.uid) {
    return next();
  }
  return res.status(401).json({ error: 'You need to be logged in to do that.' });
};
