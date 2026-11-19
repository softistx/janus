import { describe, expect, test } from 'bun:test';
import * as oauth from 'oauth4webapi';
import {
	answer,
	DISCOVERY,
	ISSUER,
	metadata,
	serversOver,
} from '../../test/issuer';
import { GuardError } from '../guard-error';

/**
 * The 256 KiB cap is chosen by `url.href`. A document that writes the same URL
 * differently (a default port, an upper-case host, a dot segment) must still
 * get the large cap for its key set and userinfo, and only those.
 */
const OVER_DEFAULT = 100 * 1024;
const padded = answer(`{"keys":[],"pad":"${'x'.repeat(OVER_DEFAULT)}"}`);

/** Whether a GET of `url` through the connection's sized transport comes back, or is refused as too large. */
async function reads(
	table: Record<string, () => Response>,
	over: Record<string, unknown>,
	url: string,
): Promise<boolean> {
	const { servers } = serversOver({
		[DISCOVERY]: answer(metadata(over)),
		...table,
	});
	const { http } = await servers({ issuer: ISSUER });
	try {
		await (await http[oauth.customFetch]?.(url, { method: 'GET' }))?.text();
		return true;
	} catch (error) {
		expect(error).toBeInstanceOf(GuardError);
		return false;
	}
}

describe('the large body cap follows the normalised URL', () => {
	const spellings = [
		['a default port', `${ISSUER}:443/jwks`],
		['an upper-case host', 'https://IDP.acme.test/jwks'],
		['a dot segment', `${ISSUER}/a/../jwks`],
	] as const;

	for (const [name, jwksUri] of spellings) {
		test(`a key set written with ${name} may exceed 64 KiB`, async () => {
			expect(
				await reads(
					{ [`${ISSUER}/jwks`]: padded },
					{ jwks_uri: jwksUri },
					`${ISSUER}/jwks`,
				),
			).toBe(true);
		});
		test(`userinfo written with ${name} may exceed 64 KiB`, async () => {
			const userinfoEndpoint = jwksUri.replace('/jwks', '/userinfo');
			expect(
				await reads(
					{ [`${ISSUER}/userinfo`]: padded },
					{ userinfo_endpoint: userinfoEndpoint },
					`${ISSUER}/userinfo`,
				),
			).toBe(true);
		});
	}

	test('any other endpoint keeps the 64 KiB cap', async () => {
		expect(
			await reads({ [`${ISSUER}/other`]: padded }, {}, `${ISSUER}/other`),
		).toBe(false);
		expect(
			await reads({ [`${ISSUER}/token`]: padded }, {}, `${ISSUER}/token`),
		).toBe(false);
	});

	test('a document without a userinfo endpoint builds the set without it', async () => {
		expect(
			await reads(
				{ [`${ISSUER}/jwks`]: padded },
				{ jwks_uri: `${ISSUER}/jwks` },
				`${ISSUER}/jwks`,
			),
		).toBe(true);
	});
});
