/**
 * Checking parsed details against what the resource declares and the client
 * may use (RFC 9396 §5, §10), then through each type's Standard Schema.
 */

import type { OAuthError } from '../errors';
import type { OAuthResource } from '../option-types';
import { canonicalJson, uniqueDetails } from './canonical';
import type { OAuthAuthorizationDetail, OAuthJsonValue } from './types';

/** A refusal's builder: `invalid_authorization_details`, with a description that names a shape and never a value. */
type Refuse = (description: string) => OAuthError;

/** Whether `locations` is exactly `[resourceUrl]`: a token is for one resource. */
function locatesOnly(detail: OAuthAuthorizationDetail, url: string): boolean {
	const locations = detail.locations;
	return (
		locations === undefined ||
		(Array.isArray(locations) && locations.length === 1 && locations[0] === url)
	);
}

/**
 * The details a request may hold, normalised.
 *
 * Each detail's type must be declared by `resource` and listed by the client
 * (`allowedTypes`, the record's `authorizationDetailsTypes`: absent means none);
 * the type's schema then
 * runs and its output replaces the detail (as plain JSON, `undefined` fields
 * dropped); `locations`, when present, must be `[resourceUrl]` on the input and again on that output, the value stored (a schema may rewrite it). A schema that throws is rethrown: it is a failure, not a refusal.
 * A schema that answers something other than an object of the same `type` is
 * the application's bug and a `TypeError`.
 */
export async function validateAuthorizationDetails(input: {
	readonly details: readonly OAuthAuthorizationDetail[];
	readonly resourceUrl: string;
	readonly resource: OAuthResource;
	readonly allowedTypes: readonly string[] | undefined;
	readonly refuse: Refuse;
}): Promise<OAuthAuthorizationDetail[]> {
	const { details, resourceUrl, resource, allowedTypes, refuse } = input;
	const declared = resource.authorizationDetails;
	const checked: OAuthAuthorizationDetail[] = [];
	for (const [index, detail] of details.entries()) {
		const where = `authorization_details[${index}]`;
		const entry =
			declared !== undefined && Object.hasOwn(declared, detail.type)
				? declared[detail.type]
				: undefined;
		if (entry === undefined) {
			throw refuse(`${where}.type is not offered for this resource`);
		}
		if (allowedTypes?.includes(detail.type) !== true) {
			throw refuse(`${where}.type is not one this client may use`);
		}
		if (!locatesOnly(detail, resourceUrl)) {
			throw refuse(`${where}.locations must be exactly the request's resource`);
		}
		const result = await entry.schema['~standard'].validate(detail);
		if (result.issues !== undefined) {
			const count = result.issues.length;
			throw refuse(
				`${where} does not match its type's schema (${count} issue${count === 1 ? '' : 's'})`,
			);
		}
		const value: unknown = result.value;
		if (
			typeof value !== 'object' ||
			value === null ||
			Array.isArray(value) ||
			(value as { readonly type?: unknown }).type !== detail.type
		) {
			throw new TypeError(
				'authorizationDetails: a type schema must answer an object that keeps its type',
			);
		}
		// A JSON round trip: plain data, no `undefined`, no shared references.
		const plain = JSON.parse(
			canonicalJson(value as OAuthJsonValue),
		) as OAuthAuthorizationDetail;
		// The check runs on the output: it is the value that is stored.
		if (!locatesOnly(plain, resourceUrl)) {
			throw refuse(`${where}.locations must be exactly the request's resource`);
		}
		checked.push(plain);
	}
	return uniqueDetails(checked);
}
