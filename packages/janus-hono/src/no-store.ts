import type { Context } from 'hono';

/**
 * Marks the response of this request as not cacheable: `Cache-Control:
 * no-store`. A body, a redirect or a cookie that carries a session token, a
 * single-use challenge or a social flow is a secret no cache may keep.
 */
export function noStore(c: Context): void {
	c.header('Cache-Control', 'no-store');
}
