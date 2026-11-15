import { describe, expect, it } from 'bun:test';
import { issuer, resource, setup } from '../../test/flow';
import { createOAuthServer } from './create';
import { OAuthError } from './errors';

describe('createOAuthServer options', () => {
	const base = () => {
		const { auth, store } = setup();
		return {
			auth,
			store,
			issuer,
			resources: { [resource]: { scopes: ['read'] } },
		};
	};

	it('refuses an issuer that is not an https URL without query or fragment', () => {
		for (const bad of [
			'id.example.test',
			'http://id.example.test',
			'https://id.example.test/?a=1',
			'https://id.example.test/#x',
		]) {
			expect(() => createOAuthServer({ ...base(), issuer: bad })).toThrow(
				TypeError,
			);
		}
		expect(() =>
			createOAuthServer({ ...base(), issuer: 'http://localhost:3000' }),
		).not.toThrow();
	});

	it('refuses no resource, or a resource that is not a URL', () => {
		expect(() => createOAuthServer({ ...base(), resources: {} })).toThrow(
			TypeError,
		);
		expect(() =>
			createOAuthServer({ ...base(), resources: { nope: { scopes: [] } } }),
		).toThrow(TypeError);
		expect(() =>
			createOAuthServer({
				...base(),
				resources: { [`${resource}#a`]: { scopes: [] } },
			}),
		).toThrow(TypeError);
	});

	it('refuses a resource that offers no scope: no request could ask for one', () => {
		expect(() =>
			createOAuthServer({
				...base(),
				resources: { [resource]: { scopes: [] } },
			}),
		).toThrow(/scopes is empty/);
	});

	it('refuses a lifetime that is not a duration', () => {
		expect(() =>
			createOAuthServer({
				...base(),
				lifetimes: { code: '60 seconds' as '60s' },
			}),
		).toThrow(TypeError);
	});

	it('refuses a store that is not an OAuthStore', () => {
		expect(() =>
			createOAuthServer({ ...base(), store: {} as never }),
		).toThrow();
	});

	it('serialises an error the way a token endpoint answers', () => {
		const error = new OAuthError('invalid_client', 'unknown client');
		expect(error.status).toBe(401);
		expect(error.toJSON()).toEqual({
			error: 'invalid_client',
			error_description: 'unknown client',
		});
	});
});
