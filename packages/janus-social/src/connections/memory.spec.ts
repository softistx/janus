import { describe, expect, test } from 'bun:test';
import { createMemoryConnections } from './memory';

const base = {
	client: { id: 'c', secret: 's' },
	revision: 1,
};
const acme = {
	...base,
	id: 'acme',
	issuer: 'https://idp.acme.test',
	domains: ['acme.test', 'Bücher.example'],
};
const globex = {
	...base,
	id: 'globex',
	issuer: 'https://idp.globex.test',
	domains: ['globex.test'],
};

describe('createMemoryConnections', () => {
	const source = createMemoryConnections([acme, globex]);

	test('finds a connection by id, and answers null for an absent one', async () => {
		expect((await source.findConnection('acme'))?.issuer).toBe(acme.issuer);
		expect(await source.findConnection('missing')).toBeNull();
	});

	test('finds a connection by domain, lowercase and unicode', async () => {
		expect((await source.findConnectionByDomain('ACME.test'))?.id).toBe('acme');
		expect((await source.findConnectionByDomain('bücher.example'))?.id).toBe(
			'acme',
		);
		expect(
			(await source.findConnectionByDomain('xn--bcher-kva.example'))?.id,
		).toBe('acme');
		expect(await source.findConnectionByDomain('other.test')).toBeNull();
		expect(await source.findConnectionByDomain('not a domain')).toBeNull();
		expect(await source.findConnectionByDomain('acme.test..')).toBeNull();
		expect(await source.findConnectionByDomain('.acme.test')).toBeNull();
		expect(await source.findConnectionByDomain('1.2.3.4')).toBeNull();
	});

	test('refuses a domain two records claim, even in another case', () => {
		expect(() =>
			createMemoryConnections([acme, { ...globex, domains: ['ACME.test'] }]),
		).toThrow('"acme.test" belongs to two connections');
	});

	test('refuses a duplicate id', () => {
		expect(() =>
			createMemoryConnections([acme, { ...acme, domains: ['x.test'] }]),
		).toThrow('duplicate id "acme"');
	});

	test('refuses a record that fails the check', () => {
		expect(() =>
			createMemoryConnections([
				{
					...acme,
					client: { id: 'c', secret: 's', idTokenSignedResponseAlg: 'HS256' },
				},
			]),
		).toThrow(TypeError);
	});
});
