/**
 * The userinfo fallback of a connection: after the ID token is verified, the
 * claims it lacks are read from the issuer's userinfo endpoint.
 */

import * as oauth from 'oauth4webapi';
import { clientOf } from './code-exchange';
import { domainOfEmail } from './connections/domain';
import { inStep, providerError } from './failure';
import type { transport } from './transport';

const STEP = 'the userinfo request';

/** What the request needs: the discovered server, its guarded transport and the client id. */
export interface UserinfoSetup {
	readonly server: oauth.AuthorizationServer;
	readonly http: ReturnType<typeof transport>;
	readonly clientId: string;
}

/** The claim names the identity reads, as the record maps them. */
export interface UserinfoNames {
	readonly email: string;
	readonly emailVerified: string;
	readonly name: string;
	readonly picture: string;
}

const text = (value: unknown): string | undefined =>
	typeof value === 'string' && value !== '' ? value : undefined;

/** The address with its domain normalised as `connectionIdentity` does; `null` when malformed (never equal). */
function canonical(address: string): string | null {
	const domain = domainOfEmail(address);
	return domain === null
		? null
		: `${address.slice(0, address.indexOf('@'))}@${domain}`;
}

/**
 * The claims to add: `name`, `picture`, `given_name`, `family_name` and `locale` one by one, the e-mail and its
 * verified flag **as one pair from one source**, so an address from one
 * answer is never vouched for by the other's flag.
 */
function gaps(
	claims: oauth.IDToken,
	info: Record<string, oauth.JsonValue | undefined>,
	names: UserinfoNames,
): Record<string, oauth.JsonValue> {
	const filled: Record<string, oauth.JsonValue> = {};
	for (const name of [
		names.name,
		names.picture,
		'given_name',
		'family_name',
		'locale',
	]) {
		const value = info[name];
		if (claims[name] === undefined && value !== undefined) filled[name] = value;
	}
	const held = text(claims[names.email]);
	const offered = text(info[names.email]);
	const flag = info[names.emailVerified];
	if (held === undefined) {
		if (offered !== undefined) {
			filled[names.email] = offered;
			// The flag comes from userinfo or not at all: a lone ID token flag never vouches for it.
			filled[names.emailVerified] = flag ?? false;
		}
	} else if (
		claims[names.emailVerified] === undefined &&
		offered !== undefined &&
		flag !== undefined &&
		canonical(offered) !== null &&
		canonical(offered) === canonical(held)
	) {
		filled[names.emailVerified] = flag;
	}
	return filled;
}

/**
 * The ID token's claims, with the ones in `names` that it lacks filled from
 * userinfo. Throws `PROVIDER_ERROR` when the issuer lists no
 * `userinfo_endpoint`, the access token is not a bearer one (DPoP is not
 * supported here), the answer is not a JSON object (a signed
 * `application/jwt` answer is not supported) with the ID token's `sub`, or the
 * endpoint fails: never a silent skip, never a merge of an answer for another
 * subject. A claim the ID token carries is never replaced, and no claim outside
 * `names` is read. The e-mail and its verified flag come from one source: both
 * from userinfo when the ID token has no e-mail (a lone ID token flag is
 * dropped), or userinfo's flag alone when its e-mail is the ID token's.
 */
export async function fillFromUserinfo(
	setup: UserinfoSetup,
	tokens: oauth.TokenEndpointResponse,
	claims: oauth.IDToken,
	names: UserinfoNames,
): Promise<oauth.IDToken> {
	return inStep(STEP, async () => {
		const subject = claims.sub;
		if (
			setup.server.userinfo_endpoint === undefined ||
			tokens.token_type !== 'bearer' ||
			typeof subject !== 'string' ||
			subject === ''
		) {
			throw providerError(STEP, 'refused');
		}
		const client = clientOf(setup.clientId);
		const response = await oauth.userInfoRequest(
			setup.server,
			client,
			tokens.access_token,
			setup.http,
		);
		const info = await oauth.processUserInfoResponse(
			setup.server,
			client,
			subject,
			response,
		);
		const merged: Record<string, oauth.JsonValue | undefined> = {
			...claims,
			...gaps(claims, info, names),
		};
		// No address from either source: a flag the ID token carries alone vouches for nothing.
		if (text(merged[names.email]) === undefined) {
			delete merged[names.emailVerified];
		}
		return merged as oauth.IDToken;
	});
}

/** `fillFromUserinfo` when the engine opted in (`names` given), else the claims as they are. */
export function withUserinfo(
	names: UserinfoNames | undefined,
	setup: UserinfoSetup,
	tokens: oauth.TokenEndpointResponse,
	claims: oauth.IDToken,
): Promise<oauth.IDToken> | oauth.IDToken {
	return names === undefined
		? claims
		: fillFromUserinfo(setup, tokens, claims, names);
}
