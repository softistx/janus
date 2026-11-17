import { describe, expect, test } from 'bun:test';
import { SocialError, type SocialStepUpRequest } from '@softistx/janus';
import { approved, FLOW, rejection } from '../test/oidc-server';
import { useOidcFake } from './oidc.fixtures';
import { oidcStepUp } from './oidc-step-up';

const { fake, state, provider } = useOidcFake();

const flow = (stepUp: SocialStepUpRequest) => ({ ...FLOW, stepUp });
const ask = (acrValues: string[] | null, maxAge: number | null) =>
	flow({ acrValues, maxAge });
const exchange = (stepUp: SocialStepUpRequest) =>
	provider().exchange({ callback: approved(), ...flow(stepUp) });
const now = () => Math.floor(Date.now() / 1000);

describe('a flow step-up request on oidcProvider', () => {
	test('is sent as acr_values and max_age', async () => {
		const url = await provider().authorizationUrl(
			ask(['urn:mfa', 'urn:hw'], 300),
		);
		expect(url.searchParams.get('acr_values')).toBe('urn:mfa urn:hw');
		expect(url.searchParams.get('max_age')).toBe('300');
		const zero = await provider().authorizationUrl(ask(null, 0));
		expect(zero.searchParams.get('max_age')).toBe('0');
		expect(zero.searchParams.has('acr_values')).toBe(false);
	});

	test('sends nothing for a plain flow', async () => {
		const url = await provider().authorizationUrl(FLOW);
		expect(url.searchParams.has('acr_values')).toBe(false);
		expect(url.searchParams.has('max_age')).toBe(false);
	});

	test('supports step-up', () => {
		expect(provider().supportsStepUp).toBe(true);
	});

	test('reports the ID token acr and auth_time on the identity', async () => {
		state.idp.claims = { acr: 'urn:mfa', auth_time: now() - 5 };
		const identity = await exchange({ acrValues: ['urn:mfa'], maxAge: 300 });
		expect(identity.acr).toBe('urn:mfa');
		expect(identity.authTime).toEqual(new Date((now() - 5) * 1000));
	});

	test('reports no evidence the ID token lacks, leaving the core to refuse', async () => {
		const identity = await exchange({ acrValues: ['urn:mfa'], maxAge: 300 });
		expect(identity.acr).toBeUndefined();
		expect(identity.authTime).toBeUndefined();
	});

	test('reports a malformed claim as no evidence', async () => {
		state.idp.claims = { acr: 5 };
		const identity = await exchange({ acrValues: null, maxAge: 300 });
		expect(identity.acr).toBeUndefined();
		expect(identity.authTime).toBeUndefined();
	});
});

describe('a flow step-up request on oidcStepUp', () => {
	const fixed = { acrValues: ['urn:mfa', 'urn:hw'], maxAge: 600 };
	const stepUp = () =>
		oidcStepUp({
			issuer: 'https://idp.example.test',
			clientId: 'client-1',
			clientSecret: 'secret-1',
			redirectUri: 'https://app.example.test/callback',
			fetch: fake.fetch,
			...fixed,
		});

	test('holds both: the acr values they share and the smaller max_age', async () => {
		const url = await stepUp().authorizationUrl(
			ask(['urn:hw', 'urn:other'], 300),
		);
		expect(url.searchParams.get('acr_values')).toBe('urn:hw');
		expect(url.searchParams.get('max_age')).toBe('300');
		const wider = await stepUp().authorizationUrl(ask(null, 3600));
		expect(wider.searchParams.get('acr_values')).toBe('urn:mfa urn:hw');
		expect(wider.searchParams.get('max_age')).toBe('600');
	});

	test('refuses a request that shares no acr value with the fixed ones', async () => {
		const error = await rejection(
			stepUp().authorizationUrl(ask(['urn:x'], null)),
		);
		expect(error).toBeInstanceOf(TypeError);
		expect(String((error as Error).message)).not.toContain('urn:');
	});

	test('still sends the fixed values for a plain flow', async () => {
		const url = await stepUp().authorizationUrl(FLOW);
		expect(url.searchParams.get('acr_values')).toBe('urn:mfa urn:hw');
		expect(url.searchParams.get('max_age')).toBe('600');
	});

	test('still holds the ID token to the fixed values, as SOCIAL_STEP_UP_UNMET', async () => {
		state.idp.claims = { acr: 'urn:password', auth_time: now() };
		const error = await rejection(
			stepUp().exchange({ callback: approved(), ...FLOW }),
		);
		expect(error).toBeInstanceOf(SocialError);
		expect((error as SocialError).code).toBe('SOCIAL_STEP_UP_UNMET');
	});
});
