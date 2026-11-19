import {
	afterEach,
	beforeEach,
	describe,
	expect,
	setSystemTime,
	test,
} from 'bun:test';
import {
	createMemoryStores,
	janus,
	type SocialIdentity,
	type SocialProvider,
} from '@softistx/janus';
import { z } from 'zod';
import { rejection } from '../../test/oidc-server';
import { connect, defaults, NOW, redeemOn } from './id-token.fixtures';

beforeEach(() => setSystemTime(new Date(NOW * 1000)));
afterEach(() => setSystemTime());

/** A provider that exchanges through a connection's checked code exchange, as the facade will. */
async function wired() {
	const rig = defaults();
	const { connection } = await connect(rig);
	const exchanged: string[] = [];
	const provider: SocialProvider = {
		async authorizationUrl(flow) {
			return new URL(`https://idp.acme.test/authorize?state=${flow.state}`);
		},
		async exchange(flow) {
			exchanged.push(flow.state);
			rig.claims = { nonce: rig.claims['nonce'] ?? flow.nonce, ...rig.claims };
			const { claims } = await redeemOn(connection, {}, flow);
			if (claims === undefined) throw new Error('no claims');
			const identity: SocialIdentity = {
				accountId: claims.sub,
				email: 'ada@example.test',
				emailVerified: true,
			};
			return identity;
		},
	};
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		store: createMemoryStores(),
		social: {
			providers: { acme: provider },
			signUp: () => ({ email: 'ada@example.test', name: 'Ada' }),
		},
	});
	return { auth, rig, exchanged };
}

const callbackOf = (url: URL | string) =>
	new URLSearchParams({
		code: 'good-code',
		state: new URL(url).searchParams.get('state') ?? '',
	});

describe('nonce and replay, through the core', () => {
	test('the flow completes once; the same callback and cookie again is FLOW_EXPIRED, with no second exchange', async () => {
		const { auth, exchanged } = await wired();
		const start = await auth.social.start({ provider: 'acme' });
		const request = { callback: callbackOf(start.url), flow: start.flow };
		expect((await auth.social.complete(request)).status).toBe('signedIn');
		expect(await rejection(auth.social.complete(request))).toMatchObject({
			code: 'FLOW_EXPIRED',
		});
		expect(exchanged).toHaveLength(1);
	});

	test('an ID token minted for another flow is refused, and the flow is spent', async () => {
		const { auth, rig } = await wired();
		rig.claims = { nonce: 'the-nonce-of-another-flow' };
		const start = await auth.social.start({ provider: 'acme' });
		const request = { callback: callbackOf(start.url), flow: start.flow };
		expect(await rejection(auth.social.complete(request))).toMatchObject({
			code: 'PROVIDER_ERROR',
			reason: 'refused',
		});
		expect(await rejection(auth.social.complete(request))).toMatchObject({
			code: 'FLOW_EXPIRED',
		});
	});

	test('an ID token with no nonce is refused', async () => {
		const { auth, rig } = await wired();
		rig.claims = { nonce: undefined };
		const start = await auth.social.start({ provider: 'acme' });
		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start.url),
					flow: start.flow,
				}),
			),
		).toMatchObject({ code: 'PROVIDER_ERROR', reason: 'refused' });
	});
});
