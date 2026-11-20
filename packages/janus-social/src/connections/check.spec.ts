import { describe, expect, test } from 'bun:test';
import { checkConnection } from './check';

const record = {
	id: 'acme',
	issuer: 'https://idp.acme.test',
	client: { id: 'client-1', secret: 'hunter2-secret' },
	domains: ['Acme.Test'],
	revision: 1,
};

function refusal(patch: Record<string, unknown>): string {
	try {
		checkConnection({ ...record, ...patch });
	} catch (error) {
		expect(error).toBeInstanceOf(TypeError);
		return (error as TypeError).message;
	}
	throw new Error('expected a refusal');
}

describe('checkConnection', () => {
	test('answers a frozen record with the defaults written in', () => {
		const checked = checkConnection(record);
		expect(checked.scopes).toEqual(['openid', 'email', 'profile']);
		expect(checked.emailTrust).toBe('claimAndDomain');
		expect(checked.domains).toEqual(['acme.test']);
		expect(Object.isFrozen(checked)).toBe(true);
		expect(Object.isFrozen(checked.client)).toBe(true);
		expect(record.domains).toEqual(['Acme.Test']);
	});

	test('converts a unicode domain to punycode and drops repeats', () => {
		const checked = checkConnection({
			...record,
			domains: ['Bücher.Example', 'xn--bcher-kva.example', ' ACME.test. '],
		});
		expect(checked.domains).toEqual(['xn--bcher-kva.example', 'acme.test']);
	});

	test('keeps the optional parts', () => {
		const checked = checkConnection({
			...record,
			emailTrust: 'domain',
			claims: { email: 'mail', emailVerified: 'mail_ok' },
			stepUp: { acrValues: ['urn:mfa'], maxAge: 300 },
			pushedAuthorization: 'always',
			dpop: true,
			requireIssParameter: true,
			client: { ...record.client, idTokenSignedResponseAlg: 'EdDSA' },
		});
		expect(checked.requireIssParameter).toBe(true);
		expect(checked.emailTrust).toBe('domain');
		expect(checked.client.idTokenSignedResponseAlg).toBe('EdDSA');
	});

	test('refuses a missing issuer, naming the field', () => {
		expect(refusal({ issuer: undefined })).toContain('"issuer"');
	});

	test('refuses an http issuer and one with a query', () => {
		expect(refusal({ issuer: 'http://idp.acme.test' })).toContain('https');
		expect(refusal({ issuer: 'https://idp.acme.test/?a=1' })).toContain(
			'no query',
		);
	});

	test.each([
		'none',
		'None',
		'NONE',
		'HS256',
		'hs256',
		'HS512',
		'RS1',
		'rs256',
	])('refuses the algorithm %s', (alg) => {
		const message = refusal({
			client: { ...record.client, idTokenSignedResponseAlg: alg },
		});
		expect(message).toContain('idTokenSignedResponseAlg');
	});

	test('refuses an unknown emailTrust', () => {
		expect(refusal({ emailTrust: 'always' })).toContain('"emailTrust"');
	});

	test('refuses a bad id and a bad revision', () => {
		expect(refusal({ id: 'Acme_1' })).toContain('"id"');
		expect(refusal({ revision: '' })).toContain('"revision"');
		expect(refusal({ revision: 1.5 })).toContain('"revision"');
	});

	test('takes a record without a revision, and writes none in', () => {
		const { revision: _dropped, ...bare } = record;
		const checked = checkConnection(bare);
		expect('revision' in checked).toBe(false);
	});

	test.each([
		'sub',
		'iss',
		'aud',
		'azp',
		'nonce',
		'at_hash',
		'acr',
		'amr',
		'auth_time',
	])('refuses a claim mapping onto the protocol claim %s', (name) => {
		expect(refusal({ claims: { email: name } })).toContain('protocol claim');
	});

	test('refuses domains that are not domain names, and empty ones', () => {
		expect(refusal({ domains: ['a@acme.test'] })).toContain('"domains"');
		expect(refusal({ domains: ['*.acme.test'] })).toContain('"domains"');
		expect(refusal({ domains: ['localhost'] })).toContain('"domains"');
		expect(refusal({ domains: [] })).toContain('"domains"');
		expect(
			checkConnection({ ...record, domains: [], emailTrust: 'claim' }).domains,
		).toEqual([]);
	});

	test('refuses a bad claim mapping, step-up, scopes and security option', () => {
		expect(refusal({ claims: { sub: 'x' } })).toContain('"claims.sub"');
		expect(refusal({ claims: { email: '' } })).toContain('"claims.email"');
		expect(refusal({ stepUp: { acrValues: [] } })).toContain('"acrValues"');
		expect(refusal({ userinfo: 'whenMissing' })).toContain(
			'"userinfo" is not a known field',
		);
		expect(refusal({ scopes: ['a b'] })).toContain('"scopes"');
		expect(refusal({ dpop: false })).toContain('"dpop"');
		expect(refusal({ requireIssParameter: 'true' })).toContain(
			'"requireIssParameter" must be a boolean',
		);
	});

	test('collects every problem and never prints a secret', () => {
		const message = refusal({
			issuer: 'nope',
			emailTrust: 'x',
			client: {
				id: '',
				secret: 'hunter2-secret',
				idTokenSignedResponseAlg: 'none',
			},
		});
		for (const field of [
			'"issuer"',
			'"emailTrust"',
			'"client.id"',
			'idTokenSignedResponseAlg',
		]) {
			expect(message).toContain(field);
		}
		expect(message).not.toContain('hunter2-secret');
	});

	test('refuses what is not an object', () => {
		expect(() => checkConnection(null)).toThrow(TypeError);
		expect(() => checkConnection([])).toThrow(TypeError);
	});

	test("leaves the caller's objects unfrozen", () => {
		const input = {
			...record,
			client: { ...record.client },
			claims: { email: 'mail' },
			stepUp: { acrValues: ['urn:mfa'] },
			domains: ['acme.test'],
		};
		const checked = checkConnection(input);
		for (const value of [input, input.client, input.claims, input.stepUp]) {
			expect(Object.isFrozen(value)).toBe(false);
		}
		expect(Object.isFrozen(input.stepUp.acrValues)).toBe(false);
		expect(checked.client).not.toBe(input.client);
		expect(Object.isFrozen(checked.stepUp?.acrValues)).toBe(true);
	});

	test('refuses an unknown top-level or client key, naming it', () => {
		expect(refusal({ extra: 1 })).toContain('"extra"');
		expect(
			refusal({ client: { ...record.client, tokenUrl: 'https://x.test' } }),
		).toContain('"client.tokenUrl"');
	});

	test.each([
		'https://x.com/a/../b',
		'https://x.com/./a',
		'https://idp.example.com//',
		'https://idp.example.com/a//b',
		'HTTPS://x.com',
		'https://X.com',
	])('refuses the issuer %s', (issuer) => {
		expect(refusal({ issuer })).toContain('"issuer"');
	});

	test.each([
		'https://x.com',
		'https://x.com/',
		'https://x.com/tenant/v2.0',
		'https://x.com/tenant/',
	])('keeps the issuer %s exactly as given', (issuer) => {
		expect(checkConnection({ ...record, issuer }).issuer).toBe(issuer);
	});

	test("holds the provider name to the core's pattern", () => {
		const id32 = `a${'b'.repeat(31)}`;
		expect(checkConnection({ ...record, id: id32 }).id).toBe(id32);
		for (const id of [`${id32}b`, '1acme', 'Acme', 'acme\n', '', 'a_b']) {
			expect(refusal({ id })).toContain('"id"');
		}
		expect(checkConnection({ ...record, id: 'a-1' }).id).toBe('a-1');
	});

	test.each([
		'a..acme.test',
		'.acme.test',
		'acme.test..',
		`${'a'.repeat(64)}.test`,
		`${'a.'.repeat(130)}test`,
		'-a.acme.test',
		'a-.acme.test',
		'1.2.3.4',
		'a_b.acme.test',
		'ac%6de.test',
		'ac me.test',
		'acme!.test',
	])('refuses the domain %s', (domain) => {
		expect(refusal({ domains: [domain] })).toContain('"domains"');
	});

	test('accepts one trailing dot, a 63-char label and a fullwidth domain', () => {
		const long = `${'a'.repeat(63)}.test`;
		expect(
			checkConnection({
				...record,
				domains: ['Acme.test.', long, 'ａｃｍｅ.test'],
			}).domains,
		).toEqual(['acme.test', long]);
	});
});
