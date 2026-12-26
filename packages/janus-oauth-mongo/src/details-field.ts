// The authorization details of a record, in and out of their stored form: one canonical JSON string (see `authorizationDetails` in collection-fields.ts).

import type { OAuthAuthorizationDetail } from '@softistx/janus-oauth';
import { canonicalAuthorizationDetails } from '@softistx/janus-oauth';

type Details = readonly OAuthAuthorizationDetail[];

/** The document member of a record's details, only when it has some: an absent field stays absent. */
export const detailsToDocument = (r: {
	readonly authorizationDetails?: Details | undefined;
}) =>
	r.authorizationDetails === undefined
		? {}
		: {
				authorizationDetails: canonicalAuthorizationDetails(
					r.authorizationDetails,
				),
			};

/**
 * The record member of a document's details, parsed again (a fresh copy, so a
 * caller cannot reach the store), or `null` when the stored value is not a
 * JSON list of objects.
 */
export const readDetails = (d: {
	readonly authorizationDetails?: string | undefined;
}) => {
	if (d.authorizationDetails === undefined) return {};
	let parsed: unknown;
	try {
		parsed = JSON.parse(d.authorizationDetails);
	} catch {
		return null;
	}
	if (
		!Array.isArray(parsed) ||
		!parsed.every(
			(one) => typeof one === 'object' && one !== null && !Array.isArray(one),
		)
	) {
		return null;
	}
	return { authorizationDetails: parsed as OAuthAuthorizationDetail[] };
};

/**
 * `readDetails`, refusing what it cannot read with a `TypeError` naming the
 * store, never the value: a store must not answer details it cannot read as a
 * broader grant.
 */
export const detailsFromDocument = (d: {
	readonly authorizationDetails?: string | undefined;
}) => {
	const read = readDetails(d);
	if (read === null) {
		throw new TypeError(
			'the Mongo OAuth store holds authorization details that are not a JSON list of objects',
		);
	}
	return read;
};
