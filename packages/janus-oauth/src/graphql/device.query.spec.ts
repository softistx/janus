import { describe, expect, it, spyOn } from 'bun:test';
import { GraphQLError } from 'graphql';
import {
	approve,
	deny,
	deviceGraphql,
	lookup,
	pendingUserCode,
} from './device.fixtures';
import { ask, codes, signedIn } from './graphql.fixtures';

describe('oauthDeviceRequest', () => {
	it('shows the pending request, for a code typed lower case with a space', async () => {
		const env = await deviceGraphql({ scopeLabels: { read: 'Read it' } });
		const { token } = await signedIn(env);
		const typed = (await pendingUserCode(env)).toLowerCase().replace('-', ' ');

		const { body } = await ask(env.yoga, lookup, token, { userCode: typed });

		expect(body.errors).toBeUndefined();
		const view = body.data?.['oauthDeviceRequest'] as {
			client: { id: string; name: string };
			scopes: { name: string; label: string }[];
			expiresAt: string;
		};
		expect(view.client).toMatchObject({
			id: 'device-1',
			name: 'Device client',
		});
		expect(view.scopes).toEqual([
			{ name: 'read', label: 'Read it' },
			{ name: 'write', label: 'write' },
		]);
		expect(new Date(view.expiresAt).getTime()).toBeGreaterThan(
			env.clock.now().getTime(),
		);
	});

	it('answers NOT_FOUND alike for an unknown, a decided and a lapsed code', async () => {
		const env = await deviceGraphql();
		const { token } = await signedIn(env);
		const decided = await pendingUserCode(env);
		await env.oauth.denyDevice(decided);
		const lapsed = await pendingUserCode(env);
		env.clock.advance(11 * 60_000);

		const answers = [];
		for (const userCode of ['BCDF-GHJK', decided, lapsed]) {
			const { status, body } = await ask(env.yoga, lookup, token, { userCode });
			answers.push([status, codes(body), body.errors?.[0]?.message]);
		}
		expect(answers[0]).toEqual([404, ['NOT_FOUND'], answers[0]?.[2]]);
		expect(answers[1]).toEqual(answers[0] as never);
		expect(answers[2]).toEqual(answers[0] as never);
	});

	it('refuses a signed-out caller with UNAUTHENTICATED and reads nothing', async () => {
		const env = await deviceGraphql();
		const userCode = await pendingUserCode(env);
		const spy = spyOn(env.store, 'findDeviceAuthorization');
		const { status, body } = await ask(env.yoga, lookup, undefined, {
			userCode,
		});
		expect(status).toBe(401);
		expect(codes(body)).toEqual(['UNAUTHENTICATED']);
		expect(spy).not.toHaveBeenCalled();
	});
});

describe('beforeUserCodeLookup', () => {
	const tooMany = () =>
		new GraphQLError('slow down', {
			extensions: { code: 'RATE_LIMITED', http: { status: 429 } },
		});

	it('runs before each of the three operations, with the context', async () => {
		const seen: unknown[] = [];
		const env = await deviceGraphql({
			beforeUserCodeLookup(ctx) {
				seen.push(typeof ctx.janus.user);
			},
		});
		const { token } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		await ask(env.yoga, lookup, token, { userCode });
		await ask(env.yoga, approve, token, { userCode });
		await ask(env.yoga, deny, token, { userCode });
		expect(seen).toEqual(['function', 'function', 'function']);
	});

	it('propagates the error it throws and never reads the store', async () => {
		const env = await deviceGraphql({
			beforeUserCodeLookup() {
				throw tooMany();
			},
		});
		const { token } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		const spy = spyOn(env.store, 'findDeviceAuthorization');
		const decide = spyOn(env.store, 'decideDeviceAuthorization');
		for (const [document, name] of [
			[lookup, 'oauthDeviceRequest'],
			[approve, 'approveOAuthDeviceRequest'],
			[deny, 'denyOAuthDeviceRequest'],
		] as const) {
			const { status, body } = await ask(env.yoga, document, token, {
				userCode,
			});
			expect(status).toBe(429);
			expect(codes(body)).toEqual(['RATE_LIMITED']);
			expect(body.errors?.[0]?.message).toBe('slow down');
			expect(body.data?.[name] ?? null).toBeNull();
		}
		expect(spy).not.toHaveBeenCalled();
		expect(decide).not.toHaveBeenCalled();
	});

	it('is optional: without it the lookups just run', async () => {
		const env = await deviceGraphql();
		const { token } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		const { body } = await ask(env.yoga, lookup, token, { userCode });
		expect(body.errors).toBeUndefined();
	});
});

describe('without the device option', () => {
	it('answers NOT_FOUND for the three operations', async () => {
		const env = await deviceGraphql({}, false);
		const { token } = await signedIn(env);
		for (const document of [lookup, approve, deny]) {
			const { status, body } = await ask(env.yoga, document, token, {
				userCode: 'BCDF-GHJK',
			});
			expect(status).toBe(404);
			expect(codes(body)).toEqual(['NOT_FOUND']);
		}
	});
});
