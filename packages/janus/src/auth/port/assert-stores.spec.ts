import { describe, expect, it } from 'bun:test';
import { assertStores } from './assert-stores';
import { createMemoryStores } from './memory';

describe('assertStores', () => {
	it('accepts a complete set of stores, and reports the optional capabilities', () => {
		expect(assertStores(createMemoryStores(), 'janus')).toEqual({
			collectExpired: true,
			collectExpiredTokens: true,
			findUsers: true,
			phoneProof: true,
		});
	});

	it('reports a store without the optional method as not collecting, not as broken', () => {
		const stores = createMemoryStores();
		const { deleteExpiredSessions: _, ...sessions } = stores.sessions;

		expect(assertStores({ ...stores, sessions }, 'janus')).toEqual({
			collectExpired: false,
			collectExpiredTokens: true,
			findUsers: true,
			phoneProof: true,
		});
	});

	it('reports a tokens store without deleteExpiredTokens as not collecting its tokens', () => {
		const stores = createMemoryStores();
		const { deleteExpiredTokens: _, ...tokens } = stores.tokens;

		expect(assertStores({ ...stores, tokens }, 'janus')).toEqual({
			collectExpired: true,
			collectExpiredTokens: false,
			findUsers: true,
			phoneProof: true,
		});
	});

	it('reports a users store without findUsers as reading one by one, not as broken', () => {
		const stores = createMemoryStores();
		const { findUsers: _, ...users } = stores.users;

		expect(assertStores({ ...stores, users }, 'janus')).toEqual({
			collectExpired: true,
			collectExpiredTokens: true,
			findUsers: false,
			phoneProof: true,
		});
	});

	it('names the call, the slot and the method, so the sentence says what to fix', () => {
		const stores = createMemoryStores();
		const { consumeToken: _, ...tokens } = stores.tokens;

		expect(() => assertStores({ ...stores, tokens }, 'janus')).toThrow(
			new TypeError(
				'janus: store.tokens has no method consumeToken, which the port requires',
			),
		);
	});

	it('refuses a missing slot with a bare TypeError: only wiring produces one', () => {
		const { sessions: _, ...stores } = createMemoryStores();

		expect(() => assertStores(stores, 'janus')).toThrow(TypeError);
		expect(() => assertStores(stores, 'janus')).toThrow(
			'janus: store.sessions is missing',
		);
		expect(() => assertStores(null, 'janus')).toThrow(TypeError);
	});

	it('refuses an optional method that is present but not a function', () => {
		// Reporting it as "unsupported" later would send the reader to the wrong
		// fix: the capability is not absent, it is miswired.
		const stores = createMemoryStores();

		expect(() =>
			assertStores(
				{
					...stores,
					sessions: { ...stores.sessions, deleteExpiredSessions: true },
				},
				'janus',
			),
		).toThrow(
			'janus: store.sessions.deleteExpiredSessions must be a function or absent',
		);
	});

	it('refuses a deleteExpiredTokens that is present but not a function', () => {
		const stores = createMemoryStores();

		expect(() =>
			assertStores(
				{ ...stores, tokens: { ...stores.tokens, deleteExpiredTokens: 1 } },
				'janus',
			),
		).toThrow(
			'janus: store.tokens.deleteExpiredTokens must be a function or absent',
		);
	});

	it('refuses a findToken that is present but not a function', () => {
		const stores = createMemoryStores();

		expect(() =>
			assertStores(
				{ ...stores, tokens: { ...stores.tokens, findToken: 'yes' } },
				'janus',
			),
		).toThrow('janus: store.tokens.findToken must be a function or absent');
	});

	it('refuses a findUsers that is present but not a function', () => {
		const stores = createMemoryStores();

		expect(() =>
			assertStores(
				{ ...stores, users: { ...stores.users, findUsers: [] } },
				'janus',
			),
		).toThrow('janus: store.users.findUsers must be a function or absent');
	});

	it('accepts stores without the optional socialLinks slot', () => {
		const { socialLinks: _, ...stores } = createMemoryStores();

		expect(() => assertStores(stores, 'janus')).not.toThrow();
	});

	it('names the missing method of a socialLinks slot that is there', () => {
		const stores = createMemoryStores();
		const { findSocialLink: _, ...socialLinks } = stores.socialLinks ?? {};

		expect(() => assertStores({ ...stores, socialLinks }, 'janus')).toThrow(
			'janus: store.socialLinks has no method findSocialLink, which the port requires',
		);
	});

	it('refuses a socialLinks slot that is not an object', () => {
		expect(() =>
			assertStores({ ...createMemoryStores(), socialLinks: 1 }, 'janus'),
		).toThrow('janus: store.socialLinks must be a social link store or absent');
	});

	it('accepts stores without the optional passkeys slot', () => {
		const { passkeys: _, ...stores } = createMemoryStores();

		expect(() => assertStores(stores, 'janus')).not.toThrow();
	});

	it('names the missing method of a passkeys slot that is there', () => {
		const stores = createMemoryStores();
		const { recordPasskeyUse: _, ...passkeys } = stores.passkeys ?? {};

		expect(() => assertStores({ ...stores, passkeys }, 'janus')).toThrow(
			'janus: store.passkeys has no method recordPasskeyUse, which the port requires',
		);
	});

	it('refuses a passkeys slot that is not an object', () => {
		expect(() =>
			assertStores({ ...createMemoryStores(), passkeys: 1 }, 'janus'),
		).toThrow('janus: store.passkeys must be a passkey store or absent');
	});

	it('refuses a countSocialLinks that is not a function', () => {
		const stores = createMemoryStores();
		const socialLinks = { ...stores.socialLinks, countSocialLinks: true };

		expect(() => assertStores({ ...stores, socialLinks }, 'janus')).toThrow(
			'store.socialLinks.countSocialLinks must be a function or absent',
		);
	});
});
