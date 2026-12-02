import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is missing. Add it to apps/server/.env');
}

const TOKEN_EXPIRES_IN = '7d';

/** Turns a plain password into a secure hash (we never store the real password). */
export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

/** Checks a plain password against the stored hash. */
export function checkPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Creates a login token that the app sends with every request. */
export function createToken(userId: string): string {
  return jwt.sign({ sub: userId }, JWT_SECRET as string, { expiresIn: TOKEN_EXPIRES_IN });
}

/** Reads a token and returns the user id, or null if the token is invalid or expired. */
export function verifyToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, JWT_SECRET as string);
    return typeof payload === 'object' && typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}
