import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Request, Response, NextFunction } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: VerifiedAuthUser;
    }
  }
}

let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;

  const envId = process.env.FIREBASE_PROJECT_ID?.trim() || process.env.GCLOUD_PROJECT?.trim();
  if (envId) {
    cachedProjectId = envId;
    return cachedProjectId;
  }

  try {
    const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId && typeof parsed.projectId === 'string') {
      cachedProjectId = parsed.projectId.trim();
      return cachedProjectId;
    }
  } catch {
    // Handled by caller
  }

  return '';
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
  lastFetchedAtMs: number;
}

let certCache: CertCache = {
  certs: {},
  expiresAtMs: 0,
  lastFetchedAtMs: 0,
};

function parseMaxAgeMs(cacheControlHeader: string | null): number {
  if (!cacheControlHeader) return 60 * 60 * 1000;
  const match = cacheControlHeader.match(/max-age=(\d+)/i);
  if (!match?.[1]) return 60 * 60 * 1000;
  const seconds = Math.min(24 * 60 * 60, Math.max(60, Number(match[1])));
  return seconds * 1000;
}

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  const hasCerts = Object.keys(certCache.certs).length > 0;

  if (hasCerts && !forceRefresh && now < certCache.expiresAtMs) {
    return certCache.certs;
  }

  // Cooldown avoids repeated remote fetches on invalid kid floods
  if (hasCerts && forceRefresh && now - certCache.lastFetchedAtMs < 60 * 1000) {
    return certCache.certs;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(GOOGLE_CERTS_URL, { signal: controller.signal });
    if (!res.ok) {
      if (hasCerts) return certCache.certs;
      throw new Error(`Unable to fetch Firebase signing keys (HTTP ${res.status}).`);
    }
    const certs = (await res.json()) as Record<string, string>;
    const maxAgeMs = parseMaxAgeMs(res.headers.get('cache-control'));
    certCache = {
      certs,
      expiresAtMs: now + maxAgeMs,
      lastFetchedAtMs: now,
    };
    return certs;
  } catch (err) {
    if (hasCerts) return certCache.certs;
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const buf = Buffer.from(segment, 'base64url');
    return JSON.parse(buf.toString('utf-8')) as T;
  } catch {
    return null;
  }
}

interface JwtHeader {
  alg?: string;
  kid?: string;
}

interface FirebaseJwtPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedAuthUser> {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project configuration is missing on the server.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid authentication token format.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new Error('Invalid authentication token structure.');
  }

  const header = decodeBase64UrlJson<JwtHeader>(headerB64);
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported authentication token algorithm.');
  }

  let certs = await getGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Authentication token signing key could not be verified.');
  }

  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = Buffer.from(signatureB64, 'base64url');
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(signingInput);
  verifier.end();

  if (!verifier.verify(certPem, signature)) {
    throw new Error('Invalid authentication token signature.');
  }

  const payload = decodeBase64UrlJson<FirebaseJwtPayload>(payloadB64);
  if (!payload) {
    throw new Error('Invalid authentication token claims.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId) {
    throw new Error('Authentication token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Authentication token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('Authentication token subject is missing.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication session has expired. Please sign in again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new Error('Authentication token issued-at claim is invalid.');
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 60) {
    throw new Error('Authentication token time claim is invalid.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: payload.email_verified === true,
  };
}

function getAllowedOwnerEmail(): string {
  const configured = process.env.ALLOWED_OWNER_EMAIL?.trim().toLowerCase();
  return configured || 'theaiclaritymethod@gmail.com';
}

export async function requireVerifiedUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentication required. Please sign in to use CommandAI services.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({
      error: 'Invalid authorization header.',
      code: 'AUTH_INVALID',
    });
    return;
  }

  try {
    const user = await verifyFirebaseIdToken(token);
    if (!user.emailVerified) {
      res.status(403).json({
        error: 'Please verify your email address before running AI requests.',
        code: 'EMAIL_NOT_VERIFIED',
      });
      return;
    }
    if (user.email.trim().toLowerCase() !== getAllowedOwnerEmail()) {
      res.status(403).json({
        error: 'Access to this private CommandAI workspace is restricted to the owner account.',
        code: 'OWNER_ONLY',
      });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to verify authentication session.';
    res.status(401).json({
      error: message,
      code: 'AUTH_INVALID',
    });
  }
}

export function createUserRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
  label: string;
}) {
  const buckets = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.authUser?.uid || req.ip || 'anonymous';
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const recent = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Too many ${options.label} requests. Please wait ${retryAfterSec}s and try again.`,
        code: 'RATE_LIMITED',
      });
      return;
    }

    recent.push(now);
    buckets.set(key, recent);

    // Opportunistic pruning so map stays bounded
    if (buckets.size > 500) {
      for (const [bucketKey, timestamps] of buckets.entries()) {
        if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
          buckets.delete(bucketKey);
        }
      }
    }

    next();
  };
}
