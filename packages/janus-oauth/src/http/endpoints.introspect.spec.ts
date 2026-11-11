import { describe, expect, it } from 'bun:test';
import { basic, issuer } from '../../test/flow';
import { jwtSetup } from '../jwt/jwt.fixtures';
import { OAuthError } from '../server/errors';
import { createOAuthEndpoints } from './endpoints';

const request = () =>
	new Request(`${issuer}/introspect`, {
		method: 'POST',
		headers: {
			'content-type': 'application/x-www-form-urlencoded',
			authorization: basic(),
		},
		body: new URLSearchParams({ token: 'x' }),
	});

describe('introspection.authorize', () => {
	it('must be a function, checked at wiring', async () => {
		const { oauth } = await jwtSetup();
		expect(() =>
			createOAuthEndpoints(oauth, {
				consentUrl: '/consent',
				introspection: { authorize: true as never },
			}),
		).toThrow(
			new TypeError(
				'createOAuthEndpoints: introspection.authorize must be a function',
			),
		);
	});

	it('rethrows a rejection, never admits the caller', async () => {
		const { oauth } = await jwtSetup();
		const down = new Error('down');
		const endpoints = createOAuthEndpoints(oauth, {
			consentUrl: '/consent',
			introspection: { authorize: () => Promise.reject(down) },
		});
		await expect(endpoints.introspect?.(request())).rejects.toBe(down);
	});

	it('answers an OAuthError it throws, like every other handler', async () => {
		const { oauth } = await jwtSetup();
		const seen: unknown[] = [];
		const endpoints = createOAuthEndpoints(oauth, {
			consentUrl: '/consent',
			onError: (error) => seen.push(error),
			introspection: {
				authorize: () => {
					throw new OAuthError('invalid_client', 'bad credentials');
				},
			},
		});
		const response = await endpoints.introspect?.(request());
		expect(response?.status).toBe(401);
		expect(response?.headers.get('www-authenticate')).toStartWith('Basic');
		expect(await response?.json()).toMatchObject({ error: 'invalid_client' });
		expect(seen).toHaveLength(1);
	});
});
