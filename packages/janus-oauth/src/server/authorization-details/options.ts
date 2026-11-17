/** The authorization details a resource declares (RFC 9396 §10.1), checked once at wiring time. */

import type { OAuthResource } from '../option-types';
import { MAX_TYPE_LENGTH } from './parse';
import type { OAuthAuthorizationDetailTypes } from './types';

/**
 * The declared types of `resources[url].authorizationDetails`, copied: `undefined`
 * when the resource declares none (an empty object counts as none). A bad
 * declaration is a `TypeError`.
 */
export function resolveDetailTypes(
	url: string,
	declared: OAuthResource['authorizationDetails'],
): OAuthAuthorizationDetailTypes | undefined {
	if (declared === undefined) return undefined;
	const where = `createOAuthServer: resources["${url}"].authorizationDetails`;
	if (typeof declared !== 'object' || declared === null) {
		throw new TypeError(`${where} must be an object of types`);
	}
	const entries = Object.entries(declared);
	for (const [type, entry] of entries) {
		if (type.length === 0 || type.length > MAX_TYPE_LENGTH) {
			throw new TypeError(
				`${where}: a type name must be 1 to ${MAX_TYPE_LENGTH} characters`,
			);
		}
		const schema = (entry as { readonly schema?: unknown } | null)?.schema;
		const standard = (schema as { readonly '~standard'?: unknown } | null)?.[
			'~standard'
		] as { readonly validate?: unknown } | undefined;
		if (typeof standard?.validate !== 'function') {
			throw new TypeError(
				`${where}["${type}"].schema must be a Standard Schema`,
			);
		}
	}
	return entries.length === 0
		? undefined
		: Object.fromEntries(
				entries.map(([type, entry]) => [type, { schema: entry.schema }]),
			);
}

/** Every type any resource declares, sorted: the metadata's `authorization_details_types_supported`. */
export function supportedDetailTypes(
	resources: Iterable<OAuthResource>,
): string[] {
	const types = new Set<string>();
	for (const resource of resources) {
		for (const type of Object.keys(resource.authorizationDetails ?? {})) {
			types.add(type);
		}
	}
	return [...types].sort();
}
