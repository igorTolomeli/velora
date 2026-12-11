import type { RequestHandler } from 'express';

const PROTOCOLS: ReadonlySet<string> = new Set(['http', 'https']);

/**
 * Chained proxies (cloudflared -> Vite -> API) append to `X-Forwarded-Proto`, producing values
 * such as `https,http`. Better Auth's Node adapter builds the request URL from the raw header,
 * which fails on lists, so keep only the client-facing value (or drop the header if invalid).
 * The auth base URL is static, so this header only affects how the request path is parsed.
 */
export const normalizeForwardedProto: RequestHandler = (req, _res, next) => {
  const header = req.headers['x-forwarded-proto'];
  if (header !== undefined) {
    const raw = Array.isArray(header) ? header[0] : header;
    const first = raw?.split(',')[0]?.trim().toLowerCase();
    if (first && PROTOCOLS.has(first)) {
      req.headers['x-forwarded-proto'] = first;
    } else {
      delete req.headers['x-forwarded-proto'];
    }
  }
  next();
};
