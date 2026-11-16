import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { fakeVerifier } from '../../../test/passkeys';
import { key } from '../../../test/second-factor';
import { scryptHasher } from '../hashers';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';

const verifier = fakeVerifier().verifier;
const good = {
	rpId: 'example.test',
	rpName: 'Clinic',
	origins: ['https://app.example.test'],
	verifier,
} as const;

/** `janus()` wired with these `passkeys` (and a TOTP unless told otherwise); JavaScript callers can pass anything. */
function wire(
	passkeys: unknown,
	options: { totp?: boolean; store?: JanusStores } = {},
) {
	return () =>
		janus({
			user: z.object({ email: z.email() }),
			password: { login: 'email' },
			store: options.store ?? createMemoryStores(),
			hasher: scryptHasher({ cost: 10 }),
			...(options.totp === false
				? {}
				: {
						secondFactor: {
							issuer: 'Clinic',
							keys: [{ id: 'k', key: key(1) }],
						},
					}),
			passkeys,
		} as never);
}

describe('janus({ passkeys })', () => {
	it('wires a good configuration', () => {
		expect(wire(good)).not.toThrow();
	});

	it('refuses passkeys without a secondFactor: a passkey only stands beside an active TOTP', () => {
		expect(wire(good, { totp: false })).toThrow(
			'janus: passkeys needs secondFactor',
		);
	});

	it('wires first-factor passkeys without a secondFactor: nothing is sealed', () => {
		expect(wire({ ...good, firstFactor: true }, { totp: false })).not.toThrow();
	});

	it('still refuses passkeys without a secondFactor when firstFactor is off', () => {
		expect(wire({ ...good, firstFactor: false }, { totp: false })).toThrow(
			'janus: passkeys needs secondFactor',
		);
	});

	it('refuses a store without the passkeys slot, naming it', () => {
		const { passkeys: _slot, ...bare } = createMemoryStores();

		expect(wire(good, { store: bare })).toThrow(
			'janus() is given passkeys and store.passkeys is missing',
		);
	});

	it.each([
		[
			'an rpId with a scheme',
			{ ...good, rpId: 'https://example.test' },
			'rpId',
		],
		['an rpId with a port', { ...good, rpId: 'example.test:8443' }, 'rpId'],
		['an empty rpId', { ...good, rpId: '' }, 'rpId'],
		['a blank rpName', { ...good, rpName: '  ' }, 'rpName'],
		['no origin', { ...good, origins: [] }, 'origins must list'],
		[
			'an origin with a path',
			{ ...good, origins: ['https://app.example.test/login'] },
			'is not an origin',
		],
		[
			'an http origin',
			{ ...good, origins: ['http://app.example.test'] },
			'must be https',
		],
		[
			'an origin off the rpId',
			{ ...good, origins: ['https://evil.test'] },
			'is not on rpId',
		],
		[
			'a lookalike of the rpId',
			{ ...good, origins: ['https://badexample.test'] },
			'is not on rpId',
		],
		[
			'a verifier missing a method',
			{ ...good, verifier: { registrationOptions: () => ({}) } },
			'verifier must be a PasskeyVerifier',
		],
		[
			'a verifier missing a method, naming the export that is one',
			{ ...good, verifier: { registrationOptions: () => ({}) } },
			'simpleWebAuthnVerifier() from @softistx/janus-passkeys',
		],
		['no verifier', { ...good, verifier: undefined }, 'verifier must be'],
		[
			'a userVerification outside the set',
			{ ...good, userVerification: 'always' },
			'userVerification',
		],
		[
			'a firstFactor that is a string',
			{ ...good, firstFactor: 'yes' },
			'firstFactor',
		],
		['a zero cap', { ...good, maxPerUser: 0 }, 'maxPerUser'],
		['a fractional cap', { ...good, maxPerUser: 1.5 }, 'maxPerUser'],
		['a cap that is a string', { ...good, maxPerUser: '10' }, 'maxPerUser'],
		[
			'a freshWithin that is no duration',
			{ ...good, freshWithin: 'soon' },
			'freshWithin',
		],
	])('refuses %s', (_name, config, message) => {
		expect(wire(config)).toThrow(message);
	});

	it('accepts http://127.0.0.1 on any port, and no other http host', () => {
		expect(
			wire({
				...good,
				rpId: '127.0.0.1',
				origins: ['http://127.0.0.1:3000', 'http://127.0.0.1'],
			}),
		).not.toThrow();
		expect(
			wire({
				...good,
				rpId: 'example.test',
				origins: ['http://app.example.test'],
			}),
		).toThrow('must be https');
		expect(
			wire({ ...good, rpId: '10.0.0.1', origins: ['http://10.0.0.1:3000'] }),
		).toThrow('must be https');
	});

	it('accepts http on localhost and on any *.localhost subdomain, on any port', () => {
		expect(
			wire({
				...good,
				rpId: 'tenant.shop.localhost',
				origins: ['http://tenant.shop.localhost:3000'],
			}),
		).not.toThrow();
		expect(
			wire({
				...good,
				rpId: 'shop.localhost',
				origins: ['http://shop.localhost', 'http://a.b.shop.localhost:8080'],
			}),
		).not.toThrow();
		expect(
			wire({
				...good,
				rpId: 'localhost',
				origins: ['http://tenant.shop.localhost:3000'],
			}),
		).not.toThrow();
	});

	it('still requires the rpId to be a registrable suffix of a *.localhost origin host', () => {
		expect(
			wire({
				...good,
				rpId: 'other.localhost',
				origins: ['http://tenant.shop.localhost:3000'],
			}),
		).toThrow('is not on rpId');
	});

	describe('relatedOrigins', () => {
		it('accepts an https origin on another host, which origins still refuses', () => {
			expect(
				wire({ ...good, relatedOrigins: ['https://shop.customer.test'] }),
			).not.toThrow();
			expect(
				wire({ ...good, origins: ['https://shop.customer.test'] }),
			).toThrow('is not on rpId');
		});

		it('points a refused origin to relatedOrigins', () => {
			expect(wire({ ...good, origins: ['https://evil.test'] })).toThrow(
				'relatedOrigins',
			);
		});

		it.each([
			['an http origin', ['http://shop.customer.test'], 'must be https'],
			[
				'an origin with a path',
				['https://shop.customer.test/x'],
				'is not an origin',
			],
			['a bare host', ['shop.customer.test'], 'is not an origin'],
		])('refuses %s', (_name, relatedOrigins, message) => {
			expect(wire({ ...good, relatedOrigins })).toThrow(message);
		});

		it('refuses a value that is not a list', () => {
			expect(wire({ ...good, relatedOrigins: 'https://a.test' })).toThrow(
				'relatedOrigins must be a list',
			);
		});

		it('allows the local dev hosts', () => {
			expect(
				wire({ ...good, relatedOrigins: ['http://localhost:5173'] }),
			).not.toThrow();
		});
	});

	it('refuses http on look-alike hosts of localhost', () => {
		for (const host of [
			'notlocalhost',
			'localhost.example.test',
			'example.test',
		]) {
			expect(
				wire({ ...good, rpId: host, origins: [`http://${host}:3000`] }),
			).toThrow('must be https');
		}
	});

	it('accepts http://localhost, a subdomain origin and the three userVerification values', () => {
		for (const userVerification of ['required', 'preferred', 'discouraged']) {
			expect(
				wire({
					...good,
					rpId: 'localhost',
					origins: ['http://localhost:5173'],
					userVerification,
				}),
			).not.toThrow();
		}
		expect(
			wire({
				...good,
				origins: ['https://example.test', 'https://a.b.example.test'],
			}),
		).not.toThrow();
	});
});
