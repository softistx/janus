import { describe, expect, test } from 'bun:test';
import { approved, FLOW } from '../test/oidc-server';
import { HOST, useOidcFake } from './oidc.fixtures';

const { fake, provider, reasonOf } = useOidcFake();
const never = () => new Promise<Response>(() => {});

describe('oidcProvider timeout', () => {
	test('a discovery document that never comes is unreachable', async () => {
		fake.on(HOST, '/.well-known/openid-configuration', never);
		expect(
			await reasonOf(provider({ timeout: 50 }).authorizationUrl(FLOW)),
		).toBe('unreachable');
	});

	test('a token endpoint that never answers is unreachable', async () => {
		fake.on(HOST, '/token', never);
		expect(
			await reasonOf(
				provider({ timeout: 50 }).exchange({ callback: approved(), ...FLOW }),
			),
		).toBe('unreachable');
	});
});
