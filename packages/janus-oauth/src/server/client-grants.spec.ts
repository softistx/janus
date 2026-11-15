import { describe, expect, it } from 'bun:test';
import { DEVICE_GRANT, type OAuthClientRecord } from '../store/types';
import { assertClientGrant, clientGrantTypes } from './client-grants';
import { fail, OAuthError } from './errors';

const client = (grantTypes?: OAuthClientRecord['grantTypes']) =>
	({
		id: 'c',
		name: 'C',
		redirectUris: [],
		source: 'registered',
		createdAt: new Date(0),
		expiresAt: null,
		...(grantTypes === undefined ? {} : { grantTypes }),
	}) satisfies OAuthClientRecord;

describe('clientGrantTypes', () => {
	it('answers the list as written', () => {
		expect(clientGrantTypes(client([DEVICE_GRANT]))).toEqual([DEVICE_GRANT]);
		expect(clientGrantTypes(client([]))).toEqual([]);
	});

	it('answers the code and refresh grants for a client with no list, never the device grant', () => {
		expect(clientGrantTypes(client())).toEqual([
			'authorization_code',
			'refresh_token',
		]);
	});
});

describe('assertClientGrant', () => {
	it('lets a listed grant through, and the default grants of a client with no list', () => {
		assertClientGrant(client(['refresh_token']), 'refresh_token', fail);
		assertClientGrant(client(), 'authorization_code', fail);
		assertClientGrant(client(), 'refresh_token', fail);
	});

	it('refuses an unlisted grant with unauthorized_client naming it', () => {
		const names = [
			['authorization_code', 'authorization code'],
			['refresh_token', 'refresh token'],
			[DEVICE_GRANT, 'device authorization'],
		] as const;
		for (const [grant, name] of names) {
			let thrown: unknown;
			try {
				assertClientGrant(client([]), grant, fail);
			} catch (error) {
				thrown = error;
			}
			expect(thrown).toBeInstanceOf(OAuthError);
			expect(thrown).toMatchObject({
				code: 'unauthorized_client',
				message: `this client is not registered for the ${name} grant`,
			});
		}
	});

	it('never implies the device grant', () => {
		expect(() => assertClientGrant(client(), DEVICE_GRANT, fail)).toThrow(
			'device authorization grant',
		);
	});
});
