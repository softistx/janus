import { describe, expect, test } from 'bun:test';
import { inspect } from 'node:util';
import type { SocialError } from '@softistx/janus';
import { approved, FLOW, rejection } from '../test/oidc-server';
import { useOidcFake } from './oidc.fixtures';

const { state, provider } = useOidcFake();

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
