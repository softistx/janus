import { describe, expect, test } from 'bun:test';
import type { SocialError } from '@softistx/janus';
import { FLOW, rejection, serveOidc } from '../test/oidc-server';
import { clavixRig, HOST, ISSUER, SECRET } from './clavix.fixtures';

const rig = clavixRig();

describe('clavixProvider: pushed authorization requests', () => {
	test('always pushes, and the visitor URL carries only client_id and request_uri', async () => {
		const url = await rig.provider().authorizationUrl(FLOW);
		expect([...url.searchParams.keys()].sort()).toEqual([
			'client_id',
			'request_uri',
		]);
		expect(url.searchParams.get('request_uri')).toBe('urn:par:clavix');
		const [push] = rig.callsTo('/par');
		expect(push?.form.get('scope')).toBe('openid email profile');
		expect(push?.form.get('code_challenge_method')).toBe('S256');
		expect(push?.form.get('client_secret')).toBe(SECRET);
	});

	test('pushes even when discovery does not say it is required', async () => {
		serveOidc(rig.fake, {
			host: HOST,
			issuer: ISSUER,
			clientId: 'clavix-client',
			metadata: {
				pushed_authorization_request_endpoint: `${ISSUER}/par`,
				require_pushed_authorization_requests: false,
			},
		});
		await rig.provider().authorizationUrl(FLOW);
		expect(rig.callsTo('/par')).toHaveLength(1);
	});

	test('a server with no PAR endpoint is a PROVIDER_ERROR', async () => {
		serveOidc(rig.fake, {
			host: HOST,
			issuer: ISSUER,
			clientId: 'clavix-client',
		});
		const error = await rejection(rig.provider().authorizationUrl(FLOW));
		expect((error as SocialError).code).toBe('PROVIDER_ERROR');
	});

	test('scopes add openid and replace the default', async () => {
		await rig.provider({ scopes: ['email'] }).authorizationUrl(FLOW);
		expect(rig.callsTo('/par')[0]?.form.get('scope')).toBe('openid email');
	});

	test('supports a flow step-up', () => {
		expect(rig.provider().supportsStepUp).toBe(true);
	});
});
