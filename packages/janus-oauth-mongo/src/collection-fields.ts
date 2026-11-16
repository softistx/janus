import { z } from 'zod';

export const at = z.date();
export const scopes = z.array(z.string());

/**
 * What OpenID Connect adds to a record: all optional, **absent when the
 * server gave none** (never `null`), so a document written before they
 * existed is read back unchanged.
 */
export const openIdFields = {
	nonce: z.string().optional(),
	authTime: at.optional(),
	amr: z.array(z.string()).optional(),
	acr: z.string().optional(),
};
