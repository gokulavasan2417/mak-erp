// MAK Tours & Travels ERP - Cryptographically Signed JWT Utility
import jwt from 'jsonwebtoken';

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || !String(secret).trim()) {
    throw new Error('FATAL: JWT_SECRET environment variable is required and is not configured.');
  }
  return String(secret).trim();
}

export function signToken(payload, options = {}) {
  const secret = getJwtSecret();
  const expiresIn = options.expiresIn || process.env.JWT_EXPIRES_IN || '7d';
  return jwt.sign(payload, secret, { expiresIn, ...options });
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('Token string required');
  }
  const secret = getJwtSecret();
  return jwt.verify(token, secret);
}

export function extractBearerToken(authHeader) {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const parts = authHeader.trim().split(/\s+/);
  if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
    return parts[1];
  }
  return null;
}

export default {
  signToken,
  verifyToken,
  extractBearerToken,
  getJwtSecret
};
