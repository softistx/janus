/** The types of rich authorization requests (RFC 9396): the details a client asks for and a resource declares. */

import type { StandardSchemaV1 } from '@softistx/janus';

/** Any JSON value: what an authorization detail may hold below its common fields. */
export type OAuthJsonValue =
	| string
	| number
	| boolean
	| null
	| readonly OAuthJsonValue[]
	| { readonly [key: string]: OAuthJsonValue };

/**
 * One authorization detail (RFC 9396 §2): a JSON object whose `type` names
 * what it is for. The common fields are typed; every other field is the type's
 * own, validated by the schema the resource declares for it.
 */
export interface OAuthAuthorizationDetail {
	/** The detail's type, as the resource declares it (1 to 64 characters). */
	readonly type: string;
	/** Where the detail applies; when present it holds exactly the request's resource. */
	readonly locations?: readonly string[];
	readonly actions?: readonly string[];
	readonly datatypes?: readonly string[];
	readonly identifier?: string;
	readonly privileges?: readonly string[];
	readonly [field: string]: OAuthJsonValue | undefined;
}

/** What a resource declares for one detail type: the schema a detail of that type must match. */
export interface OAuthAuthorizationDetailType {
	/**
	 * A Standard Schema (Zod, Valibot, ArkType…). Its output replaces the
	 * detail the client sent, so a detail is normalised once. A schema that
	 * throws is a failure and is rethrown, never turned into a refusal; a
	 * schema issue is `invalid_authorization_details`.
	 */
	readonly schema: StandardSchemaV1;
}

/** The detail types a resource declares, by type name. */
export type OAuthAuthorizationDetailTypes = Readonly<
	Record<string, OAuthAuthorizationDetailType>
>;
