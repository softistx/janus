import { describe, expect, test } from 'bun:test';
import { json } from '../test/fake-provider';
import { FLOW } from '../test/oidc-server';
import {
	credentials,
	ISSUER,
	pushing,
	useSecuredFake,
} from './oidc.secured.fixtures';
import { oidcStepUp } from './oidc-step-up';

const { fake, server, provider, callsTo, reasonOf } = useSecuredFake();

describe('pushed authorization requests', () => {
	test('leaves the URL as it was when the server does not require a push', async () => {
		server.metadata = pushing;
		const url = await provider().authorizationUrl(FLOW);
		expect(url.searchParams.get('state')).toBe(FLOW.state);
		expect(callsTo('/par')).toHaveLength(0);
	});

	test('pushes when discovery requires it, and the URL carries only client_id and request_uri', async () => {
		server.metadata = {
			...pushing,
			require_pushed_authorization_requests: true,
		};
		const url = await provider().authorizationUrl(FLOW);
		expect(url.origin + url.pathname).toBe(`${ISSUER}/authorize`);
		expect([...url.searchParams.keys()].sort()).toEqual([
			'client_id',
			'request_uri',
		]);
		expect(url.searchParams.get('request_uri')).toBe('urn:par:abc');
		const [call] = callsTo('/par');
		expect(call?.method).toBe('POST');
		expect(call?.form.get('state')).toBe(FLOW.state);
		expect(call?.form.get('nonce')).toBe(FLOW.nonce);
		expect(call?.form.get('code_challenge_method')).toBe('S256');
		expect(call?.form.get('redirect_uri')).toBe(credentials.redirectUri);
		expect(call?.form.get('scope')).toBe('openid email profile');
		expect(call?.form.get('client_secret')).toBe('secret-1');
	});

	test("'always' pushes although the server does not require it", async () => {
		server.metadata = pushing;
		const url = await provider({
			pushedAuthorization: 'always',
		}).authorizationUrl(FLOW);
		expect(url.searchParams.get('request_uri')).toBe('urn:par:abc');
	});

	test("'always' with no endpoint in discovery is a PROVIDER_ERROR", async () => {
		const error = await reasonOf(
			provider({ pushedAuthorization: 'always' }).authorizationUrl(FLOW),
		);
		expect(error.message).toContain('the pushed authorization request');
	});

	test('a server that requires a push and lists no endpoint is a PROVIDER_ERROR', async () => {
		server.metadata = { require_pushed_authorization_requests: true };
		await reasonOf(provider().authorizationUrl(FLOW));
	});

	test('a refused push is a PROVIDER_ERROR that leaks nothing', async () => {
		server.metadata = pushing;
		server.push = json(
			{ error: 'invalid_request', error_description: 'secret-1 good-code' },
			400,
		);
		const error = await reasonOf(
			provider({ pushedAuthorization: 'always' }).authorizationUrl(FLOW),
		);
		expect(error.message).toContain('the pushed authorization request');
		expect(error.reason).toBe('refused');
		const shown = `${error.message} ${JSON.stringify(error.cause)}`;
		expect(shown).not.toContain('secret-1');
		expect(shown).not.toContain(FLOW.codeVerifier);
	});

	test('an answer with no request_uri is refused', async () => {
		server.metadata = pushing;
		server.push = json({ expires_in: 60 }, 201);
		await reasonOf(
			provider({ pushedAuthorization: 'always' }).authorizationUrl(FLOW),
		);
	});

	test("keeps the authorization endpoint's own query, and does not push it", async () => {
		server.metadata = {
			require_pushed_authorization_requests: true,
			pushed_authorization_request_endpoint: `${ISSUER}/par`,
			authorization_endpoint: `${ISSUER}/authorize?p=policy&response_mode=form_post`,
		};
		const url = await provider().authorizationUrl(FLOW);
		expect(url.searchParams.get('p')).toBe('policy');
		expect(url.searchParams.has('response_mode')).toBe(false);
		expect([...url.searchParams.keys()].sort()).toEqual([
			'client_id',
			'p',
			'request_uri',
		]);
		expect(callsTo('/par')[0]?.form.has('p')).toBe(false);
		expect(callsTo('/par')[0]?.form.has('response_mode')).toBe(false);
	});

	test('pushes the step-up parameters too', async () => {
		server.metadata = {
			...pushing,
			require_pushed_authorization_requests: true,
		};
		const url = await oidcStepUp({
			...credentials,
			issuer: ISSUER,
			fetch: fake.fetch,
			acrValues: ['urn:mfa'],
			maxAge: 300,
		}).authorizationUrl(FLOW);
		expect([...url.searchParams.keys()].sort()).toEqual([
			'client_id',
			'request_uri',
		]);
		const [call] = callsTo('/par');
		expect(call?.form.get('acr_values')).toBe('urn:mfa');
		expect(call?.form.get('max_age')).toBe('300');
	});

	test('rejects an unknown mode at wiring', () => {
		expect(() =>
			provider({ pushedAuthorization: 'sometimes' as 'auto' }),
		).toThrow(/"pushedAuthorization" must be 'auto' or 'always'/);
	});
});
