// Auth crypto facade — delegates directly to core security primitives without duplication.
export {
  generateRandomHex,
  generateSecureToken,
  timingSafeCompare as timingSafeEqual,
  hashPassword,
  hashPasswordScrypt,
  verifyPassword,
  hashToken,
} from '../security/crypto_primitives';
