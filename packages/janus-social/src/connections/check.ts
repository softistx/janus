/**
 * `checkConnection`: the one gate a connection record passes, on the
 * application's admin write path and again when the memory source is built.
 */

import { checkScopes, checkSecurity, requireText } from '../check-options';
import { checkStepUp } from '../step-up';
import { build, CLAIM_KEYS, CLIENT_KEYS } from './build';
import { normalizeDomain } from './domain';
import { checkIssuer } from './issuer';
import {
	CONNECTION_ALGORITHMS,
	type ConnectionAlgorithm,
	type EmailTrust,
	type OidcConnection,
} from './types';

const WHERE = 'checkConnection';
export const PROVIDER_NAME = /^[a-z][a-z0-9-]{0,31}$/; // the core's pattern (resolve-social.ts)
const TRUSTS = ['claimAndDomain', 'domain', 'claim'] as const;
const RECORD_KEYS = [
	'id',
	'issuer',
	'client',
	'domains',
	'revision',
	'emailTrust',
	'scopes',
	'claims',
	'stepUp',
	'requireIssParameter',
	'userinfo',
	'hostedDomain',
	'pushedAuthorization',
	'dpop',
];
/** The scopes of a connection that lists none. */
export const DEFAULT_SCOPES = ['openid', 'email', 'profile'];
/** Claims the protocol itself defines: mapping one to the e-mail or the name would let a token's own fields speak for the visitor. */
const PROTOCOL_CLAIMS = [
	'sub',
	'iss',
	'aud',
	'azp',
	'nonce',
	'at_hash',
	'acr',
	'amr',
	'auth_time',
];

/** Runs a throwing check and keeps its message instead. */
function collect(problems: string[], run: () => void): void {
	try {
		run();
	} catch (error) {
		problems.push(error instanceof Error ? error.message : String(error));
	}
}

export const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

function refuseUnknown(
	problems: string[],
	object: Record<string, unknown>,
	allowed: readonly string[],
	prefix: string,
): void {
	for (const key of Object.keys(object)) {
		if (!allowed.includes(key)) {
			problems.push(`${WHERE}: "${prefix}${key}" is not a known field`);
		}
	}
}

function checkClient(problems: string[], client: unknown): void {
	if (!isObject(client)) {
		problems.push(`${WHERE}: "client" must be an object`);
		return;
	}
	refuseUnknown(problems, client, CLIENT_KEYS, 'client.');
	collect(problems, () => requireText(WHERE, 'client.id', client['id']));
	collect(problems, () =>
		requireText(WHERE, 'client.secret', client['secret']),
	);
	const auth = client['authentication'];
	if (auth !== undefined && auth !== 'post' && auth !== 'basic') {
		problems.push(
			`${WHERE}: "client.authentication" must be 'post' or 'basic'`,
		);
	}
	const alg = client['idTokenSignedResponseAlg'];
	if (
		alg !== undefined &&
		!CONNECTION_ALGORITHMS.includes(alg as ConnectionAlgorithm)
	) {
		problems.push(
			`${WHERE}: "client.idTokenSignedResponseAlg" must be one of ${CONNECTION_ALGORITHMS.join(', ')} (never none or HS*)`,
		);
	}
}

function checkDomains(
	problems: string[],
	domains: unknown,
	trust: unknown,
): readonly string[] {
	if (!Array.isArray(domains)) {
		problems.push(`${WHERE}: "domains" must be an array of e-mail domains`);
		return [];
	}
	const before = problems.length;
	const found: string[] = [];
	for (const domain of domains) {
		const ascii = normalizeDomain(domain);
		if (ascii === null) {
			problems.push(
				`${WHERE}: "domains" holds a value that is not a domain name`,
			);
		} else if (!found.includes(ascii)) {
			found.push(ascii);
		}
	}
	if (found.length === 0 && trust !== 'claim' && problems.length === before) {
		problems.push(
			`${WHERE}: "domains" must not be empty unless emailTrust is 'claim'`,
		);
	}
	return found;
}

function checkClaimNames(problems: string[], claims: unknown): void {
	if (claims === undefined) return;
	if (!isObject(claims)) {
		problems.push(`${WHERE}: "claims" must be an object`);
		return;
	}
	for (const key of Object.keys(claims)) {
		if (!(CLAIM_KEYS as readonly string[]).includes(key)) {
			problems.push(
				`${WHERE}: "claims.${key}" is not a claim that can be mapped`,
			);
		}
	}
	for (const key of CLAIM_KEYS) {
		const name = claims[key];
		if (name === undefined) continue;
		collect(problems, () => requireText(WHERE, `claims.${key}`, name));
		if (typeof name === 'string' && PROTOCOL_CLAIMS.includes(name.trim())) {
			problems.push(
				`${WHERE}: "claims.${key}" must not name a protocol claim (${PROTOCOL_CLAIMS.join(', ')})`,
			);
		}
	}
}

function checkStep(problems: string[], stepUp: unknown): void {
	if (stepUp === undefined) return;
	if (!isObject(stepUp)) {
		problems.push(`${WHERE}: "stepUp" must be an object`);
		return;
	}
	collect(problems, () =>
		checkStepUp(WHERE, stepUp['acrValues'], stepUp['maxAge']),
	);
}

/** The lowercase domain of `hostedDomain`, or `undefined` when unset or refused. */
function checkHostedDomain(
	problems: string[],
	value: unknown,
): string | undefined {
	if (value === undefined) return undefined;
	const domain = normalizeDomain(value);
	if (domain === null)
		problems.push(`${WHERE}: "hostedDomain" must be a domain`);
	return domain ?? undefined;
}

function checkRevision(problems: string[], revision: unknown): void {
	if (revision === undefined) return;
	const ok =
		(typeof revision === 'string' && revision !== '') ||
		(typeof revision === 'number' &&
			Number.isInteger(revision) &&
			revision >= 0);
	if (!ok) {
		problems.push(
			`${WHERE}: "revision" must be a non-empty string or a non-negative integer when given`,
		);
	}
}

/**
 * Validates a connection record and answers it frozen, with the defaults
 * written in (`scopes`, `emailTrust`) and the domains normalised. Throws one
 * `TypeError` listing every problem by field name, never a value (the
 * secret is in there). An unknown key, at the top or in `client`, is refused.
 * Call it before storing a record.
 *
 * The answer is built from the validated fields in fresh objects: the
 * caller's record is never frozen or kept. The issuer is stored and compared
 * exactly as given (the discovery check compares it byte for byte), so it
 * must be written with a lowercase `https` scheme and host and no empty, `.`
 * or `..` path segment. Its host (loopback, private ranges) is not policed
 * here but by the guarded fetch that reads its discovery document.
 */
export function checkConnection(record: unknown): OidcConnection {
	if (!isObject(record)) {
		throw new TypeError(`${WHERE}: the record must be an object`);
	}
	const problems: string[] = [];
	if (typeof record['id'] !== 'string' || !PROVIDER_NAME.test(record['id'])) {
		problems.push(`${WHERE}: "id" must match ${PROVIDER_NAME}`);
	}
	refuseUnknown(problems, record, RECORD_KEYS, '');
	checkIssuer(problems, record['issuer']);
	checkClient(problems, record['client']);
	const trust = record['emailTrust'] ?? 'claimAndDomain';
	if (!(TRUSTS as readonly unknown[]).includes(trust)) {
		problems.push(
			`${WHERE}: "emailTrust" must be 'claimAndDomain', 'domain' or 'claim'`,
		);
	}
	const domains = checkDomains(problems, record['domains'], trust);
	let scopes: readonly string[] = DEFAULT_SCOPES;
	collect(problems, () => {
		scopes = checkScopes(WHERE, record['scopes'] ?? DEFAULT_SCOPES);
	});
	collect(problems, () => checkSecurity(WHERE, record));
	checkClaimNames(problems, record['claims']);
	checkStep(problems, record['stepUp']);
	checkRevision(problems, record['revision']);
	const requireIss = record['requireIssParameter'];
	if (requireIss !== undefined && typeof requireIss !== 'boolean') {
		problems.push(`${WHERE}: "requireIssParameter" must be a boolean`);
	}
	const userinfo = record['userinfo'];
	if (userinfo !== undefined && typeof userinfo !== 'boolean') {
		problems.push(`${WHERE}: "userinfo" must be a boolean`);
	}
	if (
		userinfo === true &&
		record['dpop'] !== undefined &&
		record['dpop'] !== false
	) {
		problems.push(
			`${WHERE}: "userinfo" cannot be combined with "dpop" (userinfo is called with a bearer token only)`,
		);
	}
	const hosted = checkHostedDomain(problems, record['hostedDomain']);
	if (problems.length > 0) throw new TypeError(problems.join('\n'));
	return build(record, scopes, domains, trust as EmailTrust, hosted);
}
