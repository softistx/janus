import { describe, expect, test } from 'bun:test';
import { inspect } from 'node:util';
import type { SocialError } from '@softistx/janus';
import { approved, FLOW, rejection } from '../test/oidc-server';
import { credentials, ISSUER, useOidcFake } from './oidc.fixtures';
import { oidcStepUp } from './oidc-step-up';

const { fake, state, provider } = useOidcFake();

describe('oidcProvider keeps nothing of what the provider sent', () => {
	test('a token response oauth4webapi refuses is not in the error', async () => {
		state.idp.tokenResponse = {
			access_token: 'LEAK-ACCESS',
			refresh_token: 'LEAK-REFRESH',
			token_type: 'mac',
			id_token: 'LEAK-ID',
		};
		const error = await rejection(
			provider().exchange({ callback: approved(), ...FLOW }),
		);
		expectNoLeak(error);
	});

	test('a nonce mismatch does not keep the claims', async () => {
		state.idp.claims = { nonce: 'other', email: 'leak@example.test' };
		expectNoLeak(
			await rejection(provider().exchange({ callback: approved(), ...FLOW })),
			['leak@example.test'],
		);
	});

	test('a refused code does not keep the callback', async () => {
		expectNoLeak(
			await rejection(
				provider().exchange({ callback: approved('stale-code'), ...FLOW }),
			),
			['stale-code'],
		);
	});

	test('a step-up the ID token does not prove keeps neither the asked nor the reported values', async () => {
		state.idp.claims = {
			acr: 'LEAK-ACR',
			auth_time: 1,
			email: 'leak@example.test',
		};
		const url = await provider().authorizationUrl({
			...FLOW,
			stepUp: { acrValues: ['LEAK-ASKED'], maxAge: 60 },
		});
		expect(url.searchParams.get('acr_values')).toBe('LEAK-ASKED');
		const identity = await provider().exchange({
			callback: approved(),
			...FLOW,
			stepUp: { acrValues: ['LEAK-ASKED'], maxAge: 60 },
		});
		// The core refuses a mismatch; the preset reports and never throws values.
		expect(identity.acr).toBe('LEAK-ACR');
		const fixed = oidcStepUp({
			...credentials,
			issuer: ISSUER,
			fetch: fake.fetch,
			acrValues: ['LEAK-ASKED'],
		});
		const error = await rejection(
			fixed.exchange({ callback: approved(), ...FLOW }),
		);
		expect((error as SocialError).code).toBe('SOCIAL_STEP_UP_UNMET');
		expectNoLeak(error, ['LEAK-ACR', 'LEAK-ASKED', 'leak@example.test']);
	});

	test('a combination with no common acr value does not name them', async () => {
		const fixed = oidcStepUp({
			...credentials,
			issuer: ISSUER,
			fetch: fake.fetch,
			acrValues: ['LEAK-FIXED'],
		});
		expectNoLeak(
			await rejection(
				fixed.authorizationUrl({
					...FLOW,
					stepUp: { acrValues: ['LEAK-ASKED'], maxAge: null },
				}),
			),
			['LEAK-FIXED', 'LEAK-ASKED'],
		);
	});
});

function expectNoLeak(error: unknown, secrets: string[] = []) {
	const e = error as SocialError;
	const seen = [
		JSON.stringify(e, Object.getOwnPropertyNames(e)),
		JSON.stringify(e.cause),
		inspect(e, { depth: 10 }),
		String(e.message),
	].join('\n');
	for (const secret of [
		'LEAK-',
		'good-code',
		'access-token-1',
		'secret-1',
		...secrets,
	]) {
		expect(seen).not.toContain(secret);
	}
}
