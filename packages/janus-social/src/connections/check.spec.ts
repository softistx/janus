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
			userinfo: 'whenMissing',
			client: { ...record.client, idTokenSignedResponseAlg: 'EdDSA' },
		});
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

	test.each(['none', 'HS256', 'HS512', 'RS1', 'rs256'])(
		'refuses the algorithm %s',
		(alg) => {
			const message = refusal({
				client: { ...record.client, idTokenSignedResponseAlg: alg },
			});
			expect(message).toContain('idTokenSignedResponseAlg');
		},
	);

	test('refuses an unknown emailTrust', () => {
		expect(refusal({ emailTrust: 'always' })).toContain('"emailTrust"');
	});

	test('refuses a bad id and a bad revision', () => {
		expect(refusal({ id: 'Acme_1' })).toContain('"id"');
		expect(refusal({ revision: '' })).toContain('"revision"');
		expect(refusal({ revision: 1.5 })).toContain('"revision"');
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

	test('refuses a bad claim mapping, step-up, userinfo, scopes and security option', () => {
		expect(refusal({ claims: { sub: 'x' } })).toContain('"claims.sub"');
		expect(refusal({ claims: { email: '' } })).toContain('"claims.email"');
		expect(refusal({ stepUp: { acrValues: [] } })).toContain('"acrValues"');
		expect(refusal({ userinfo: 'always' })).toContain('"userinfo"');
		expect(refusal({ scopes: ['a b'] })).toContain('"scopes"');
		expect(refusal({ dpop: false })).toContain('"dpop"');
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
});
