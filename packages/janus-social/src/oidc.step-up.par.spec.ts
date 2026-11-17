import { describe, expect, test } from 'bun:test';
import { FLOW } from '../test/oidc-server';
import { pushing, useSecuredFake } from './oidc.secured.fixtures';

const { server, provider, callsTo } = useSecuredFake();

describe('a flow step-up request on a pushed authorization request', () => {
	test('travels in the pushed body, not in the visitor URL', async () => {
		server.metadata = {
			...pushing,
			require_pushed_authorization_requests: true,
		};
		const url = await provider().authorizationUrl({
			...FLOW,
			stepUp: { acrValues: ['urn:mfa'], maxAge: 120 },
		});
		expect([...url.searchParams.keys()].sort()).toEqual([
			'client_id',
			'request_uri',
		]);
		const [call] = callsTo('/par');
		expect(call?.form.get('acr_values')).toBe('urn:mfa');
		expect(call?.form.get('max_age')).toBe('120');
	});
});
