import { z } from 'zod';

export const at = z.date();
export const scopes = z.array(z.string());

/**
 * The RFC 9396 authorization details of a record, as **one canonical JSON
 * string** (keys sorted, no whitespace): a detail is arbitrary JSON, whose
 * keys (`$x`, `a.b`) collide with MongoDB's field rules, and nothing queries
 * it. Absent when the record has none (never `null`), so a document written
 * before they existed is read back unchanged.
 */
export const authorizationDetails = z.string().optional();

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
	sid: z.string().optional(),
};
