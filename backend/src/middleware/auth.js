import jwt from 'jsonwebtoken';
export function authRequired(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ success:false, message:'Tizimga kiring.' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ success:false, message:'Sessiya tugagan. Qayta kiring.' });
  }
}
export function adminRequired(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ success:false, message:'Faqat admin uchun.' });
  next();
}
