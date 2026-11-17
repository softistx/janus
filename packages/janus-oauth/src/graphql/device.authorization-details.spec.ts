import { describe, expect, it } from 'bun:test';
import {
	deviceParams,
	deviceUri,
	pollParams,
	upsertDeviceClient,
} from '../../test/device';
import {
	account,
	detailsResources,
	payment,
	refund,
	wire,
} from '../server/authorization-details.fixtures';
import { ask, codes, graphqlSetup, signedIn } from './graphql.fixtures';

/** The device GraphQL setup on a server whose resource declares `payment` and `account`, with a client that opted in to both. */
async function detailsGraphql() {
	const env = await graphqlSetup(
		{},
		{
			server: {
				resources: detailsResources(),
				deviceAuthorization: { verificationUri: deviceUri },
			},
		},
	);
	await upsertDeviceClient(env.store, env.clock, {
		authorizationDetailsTypes: ['payment', 'account'],
	});
	return env;
}

type Env = Awaited<ReturnType<typeof detailsGraphql>>;

async function pending(env: Env, withDetails = true) {
	return (
		await env.oauth.authorizeDevice(
			deviceParams({
				// biome-ignore lint/style/useNamingConvention: an OAuth wire key
				authorization_details: withDetails ? wire(payment, account) : undefined,
			}),
		)
	).user_code;
}

const lookup = `query ($userCode: String!) {
	oauthDeviceRequest(userCode: $userCode) { scopes { name } authorizationDetails }
}`;
const approve = `mutation ($userCode: String!, $scopes: [String!], $details: String) {
	approveOAuthDeviceRequest(userCode: $userCode, scopes: $scopes, authorizationDetails: $details)
}`;

describe('oauthDeviceRequest authorizationDetails', () => {
	it('returns the validated details as a JSON array string', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const userCode = await pending(env);
		const { body } = await ask(env.yoga, lookup, token, { userCode });
		const view = body.data?.['oauthDeviceRequest'] as {
			authorizationDetails: string;
		};
		expect(JSON.parse(view.authorizationDetails)).toEqual([payment, account]);
	});

	it('is null for a request that asked for none', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const userCode = await pending(env, false);
		const { body } = await ask(env.yoga, lookup, token, { userCode });
		expect(body.data?.['oauthDeviceRequest']).toMatchObject({
			authorizationDetails: null,
		});
	});
});

describe('approveOAuthDeviceRequest authorizationDetails', () => {
	it('allows all the details when none is selected', async () => {
		const env = await detailsGraphql();
		const { token, user } = await signedIn(env);
		const userCode = await pending(env);
		await ask(env.yoga, approve, token, { userCode });
		const [grant] = await env.store.listUserGrants(user.id);
		expect(grant?.authorizationDetails).toEqual([payment, account]);
	});

	it('allows the selected details only', async () => {
		const env = await detailsGraphql();
		const { token, user } = await signedIn(env);
		const userCode = await pending(env);
		const { body } = await ask(env.yoga, approve, token, {
			userCode,
			details: wire(account),
		});
		expect(body.data?.['approveOAuthDeviceRequest']).toBe(true);
		const [grant] = await env.store.listUserGrants(user.id);
		expect(grant?.authorizationDetails).toEqual([account]);
	});

	it('approves a request that asked only for details with scopes: [] and a non-empty selection, or with scopes omitted', async () => {
		const env = await detailsGraphql();
		const { token, user } = await signedIn(env);
		const auth = await env.oauth.authorizeDevice(
			deviceParams({
				scope: undefined,
				// biome-ignore lint/style/useNamingConvention: an OAuth wire key
				authorization_details: wire(payment),
			}),
		);
		const { status, body } = await ask(env.yoga, approve, token, {
			userCode: auth.user_code,
			scopes: [],
			details: wire(payment),
		});
		expect(status).toBe(200);
		expect(body.data?.['approveOAuthDeviceRequest']).toBe(true);
		env.clock.advance(6_000);
		const tokens = await env.oauth.exchangeDeviceCode(
			pollParams(auth.device_code),
		);
		expect(tokens.authorization_details).toEqual([payment]);
		expect((await env.store.listUserGrants(user.id))[0]?.scopes).toEqual([]);
	});

	it('refuses scopes: [] and details: "[]" with BAD_USER_INPUT before the lookup', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const userCode = await pending(env);
		const { status, body } = await ask(env.yoga, approve, token, {
			userCode,
			scopes: [],
			details: '[]',
		});
		expect(status).toBe(400);
		expect(codes(body)).toEqual(['BAD_USER_INPUT']);
		expect(await env.oauth.deviceRequest(userCode)).not.toBeNull();
	});

	it('answers NOT_FOUND for a detail that was not asked for, as for an unasked scope, and keeps the request', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const userCode = await pending(env);
		const { status, body } = await ask(env.yoga, approve, token, {
			userCode,
			details: wire(refund),
		});
		expect(status).toBe(404);
		expect(codes(body)).toEqual(['NOT_FOUND']);
		expect(await env.oauth.deviceRequest(userCode)).not.toBeNull();
	});

	it('approves a details-only request with scopes omitted', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const auth = await env.oauth.authorizeDevice(
			deviceParams({
				scope: undefined,
				// biome-ignore lint/style/useNamingConvention: an OAuth wire key
				authorization_details: wire(payment),
			}),
		);
		const { body } = await ask(env.yoga, approve, token, {
			userCode: auth.user_code,
		});
		expect(body.data?.['approveOAuthDeviceRequest']).toBe(true);
	});

	it('allows all the scopes and no detail for scopes omitted with "[]"', async () => {
		const env = await detailsGraphql();
		const { token, user } = await signedIn(env);
		const userCode = await pending(env);
		const { body } = await ask(env.yoga, approve, token, {
			userCode,
			details: '[]',
		});
		expect(body.data?.['approveOAuthDeviceRequest']).toBe(true);
		const [grant] = await env.store.listUserGrants(user.id);
		expect(grant?.scopes).toEqual(['read', 'write']);
		expect(grant?.authorizationDetails ?? []).toEqual([]);
	});

	it('answers a details-only request approved with scopes omitted and "[]" as a dead code', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const auth = await env.oauth.authorizeDevice(
			deviceParams({
				scope: undefined,
				// biome-ignore lint/style/useNamingConvention: an OAuth wire key
				authorization_details: wire(payment),
			}),
		);
		const live = await ask(env.yoga, approve, token, {
			userCode: auth.user_code,
			details: '[]',
		});
		const dead = await ask(env.yoga, approve, token, {
			userCode: 'bcdf-ghjk',
			details: '[]',
		});
		expect([live.status, codes(live.body)]).toEqual([404, ['NOT_FOUND']]);
		expect(live.body).toEqual(dead.body);
	});

	it('answers a live code and a dead one alike, for every argument combination that allows nothing or more than was asked', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const plain = await pending(env, false);
		const withDetails = await pending(env);
		const combos: Record<string, unknown>[] = [
			{ scopes: [] },
			{ scopes: [], details: '[]' },
			{ details: wire(refund) },
			{ scopes: ['admin'] },
		];
		for (const extra of combos) {
			const dead = await ask(env.yoga, approve, token, {
				userCode: 'bcdf-ghjk',
				...extra,
			});
			for (const userCode of [plain, withDetails]) {
				const live = await ask(env.yoga, approve, token, {
					userCode,
					...extra,
				});
				expect([live.status, live.body]).toEqual([dead.status, dead.body]);
			}
		}
		expect(await env.oauth.deviceRequest(plain)).not.toBeNull();
		expect(await env.oauth.deviceRequest(withDetails)).not.toBeNull();
	});

	it('refuses a selection that is not a JSON array of objects with BAD_USER_INPUT', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const userCode = await pending(env);
		for (const details of ['not json', '{"type":"payment"}', '[1]', '[[]]']) {
			const { status, body } = await ask(env.yoga, approve, token, {
				userCode,
				details,
			});
			expect([status, codes(body)]).toEqual([400, ['BAD_USER_INPUT']]);
		}
		expect(await env.oauth.deviceRequest(userCode)).not.toBeNull();
	});

	it('holds the selection to the limits every input has, and echoes no value', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const userCode = await pending(env);
		const secret = 'sEcReT-value';
		const cases: Record<string, string> = {
			'is longer than 8192 bytes': `[{"type":"payment","note":"${'x'.repeat(9000)}"}]`,
			'is nested deeper than 8 levels': `[{"type":"payment","a":${'['.repeat(9)}"${secret}"${']'.repeat(9)}}]`,
			'holds a number outside the safe range': `[{"type":"payment","amount":1e300,"note":"${secret}"}]`,
			'writes a key twice in one object': `[{"type":"payment","${secret}":1,"${secret}":2}]`,
		};
		for (const [message, details] of Object.entries(cases)) {
			const { status, body } = await ask(env.yoga, approve, token, {
				userCode,
				details,
			});
			expect([status, codes(body)]).toEqual([400, ['BAD_USER_INPUT']]);
			const text = body.errors?.[0]?.message ?? '';
			expect(text).toBe(`authorizationDetails ${message}`);
			expect(text).not.toContain(secret);
		}
		expect(await env.oauth.deviceRequest(userCode)).not.toBeNull();
	});
});
