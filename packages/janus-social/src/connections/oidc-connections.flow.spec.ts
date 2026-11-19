import { afterEach, describe, expect, test } from 'bun:test';
import { fixedClock, type SocialError } from '@softistx/janus';
import { rejection } from '../../test/oidc-server';
import { begin, core, rig } from './oidc-connections.fixtures';

let current: ReturnType<typeof rig> | undefined;
const start = (...args: Parameters<typeof rig>) => {
	current = rig(...args);
	return current;
};
afterEach(() => current?.close());

const code = async (run: Promise<unknown>) =>
	(await rejection(run)) as SocialError;

describe('two tenants through the core', () => {
	test('each tenant signs in at its own provider, with its own identity', async () => {
		const r = start(['acme', 'globex']);
		const { connections, calls } = r;
		r.server('acme').claims = { sub: 'acme-1', email: 'ada@acme.test' };
		r.server('globex').claims = { sub: 'globex-1', email: 'bob@globex.test' };
		const auth = core(connections);

		const one = await begin(r, auth, 'acme');
		expect(new URL(one.start.url).origin).toBe('https://idp-acme.test');
		const two = await begin(r, auth, 'globex');
		expect(new URL(two.start.url).origin).toBe('https://idp-globex.test');

		const [first, second] = [await one.run(), await two.run()];
		expect(first.status).toBe('signedIn');
		expect(second.status).toBe('signedIn');
		expect(calls('idp-acme.test', '/token')).toBe(1);
		expect(calls('idp-globex.test', '/token')).toBe(1);
	});

	test('the same subject at two tenants is two accounts', async () => {
		const r = start(['acme', 'globex']);
		const { connections } = r;
		r.server('acme').claims = { sub: 'same-subject', email: 'ada@acme.test' };
		r.server('globex').claims = {
			sub: 'same-subject',
			email: 'ada@globex.test',
		};
		const auth = core(connections);
		const one = (await (await begin(r, auth, 'acme')).run()) as {
			user: { id: string };
		};
		const two = (await (await begin(r, auth, 'globex')).run()) as {
			user: { id: string };
		};
		expect(one.user.id).not.toBe(two.user.id);
	});

	test('an unknown tenant is SOCIAL_PROVIDER_UNKNOWN', async () => {
		const r = start(['acme']);
		const { connections } = r;
		const error = await code(
			core(connections).social.start({ provider: 'nobody' }),
		);
		expect(error.code).toBe('SOCIAL_PROVIDER_UNKNOWN');
	});

	test('two sign-ins starting at once share one discovery', async () => {
		const r = start(['acme']);
		const auth = core(r.connections);
		await Promise.all([
			auth.social.start({ provider: 'acme' }),
			auth.social.start({ provider: 'acme' }),
		]);
		expect(r.calls('idp-acme.test', '/.well-known/openid-configuration')).toBe(
			1,
		);
	});

	test('the ID token signature is verified: the keys are fetched', async () => {
		const r = start(['acme']);
		const { connections, calls } = r;
		const auth = core(connections);
		await (await begin(r, auth, 'acme')).run();
		expect(calls('idp-acme.test', '/jwks')).toBe(1);
	});

	test('a forged ID token is refused end to end', async () => {
		const r = start(['acme']);
		const { connections } = r;
		r.server('acme').signer = 'stranger';
		const error = await code((await begin(r, core(connections), 'acme')).run());
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(error.reason).toBe('refused');
	});

	test("an ID token whose issuer is not the connection's is refused", async () => {
		const r = start(['acme']);
		const { connections } = r;
		r.server('acme').claims = { iss: 'https://idp-evil.test' };
		const error = await code((await begin(r, core(connections), 'acme')).run());
		expect(error.code).toBe('PROVIDER_ERROR');
	});
});

describe('mix-up', () => {
	test("tenant globex's callback with tenant acme's cookie is refused", async () => {
		const r = start(['acme', 'globex']);
		const { connections } = r;
		const auth = core(connections);
		const acme = await begin(r, auth, 'acme');
		const globex = await begin(r, auth, 'globex');
		const error = await code(
			auth.social.complete({
				callback: globex.callback,
				flow: acme.start.flow,
			}),
		);
		expect(error.code).toBe('FLOW_MISMATCH');
	});

	test('a callback that names another issuer is refused when the server advertises it', async () => {
		const r = start(['acme', 'globex'], {}, {}, ['acme']);
		const auth = core(r.connections);
		const { start: begun, callback } = await begin(r, auth, 'acme');
		callback.set('iss', 'https://idp-globex.test');
		const error = await code(
			auth.social.complete({ callback, flow: begun.flow }),
		);
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(error.reason).toBe('refused');
	});
});

describe('per record security', () => {
	test('PAR is applied to the tenant that asks for it, not to the other', async () => {
		const r = start(
			['acme', 'globex'],
			{},
			{
				acme: { pushedAuthorization: 'always' },
			},
		);
		const { connections, calls } = r;
		const auth = core(connections);
		const pushed = new URL((await begin(r, auth, 'acme')).start.url);
		const plain = new URL((await begin(r, auth, 'globex')).start.url);
		expect(pushed.searchParams.get('request_uri')).toBe('urn:par:abc');
		expect(plain.searchParams.has('request_uri')).toBe(false);
		expect(calls('idp-acme.test', '/par')).toBe(1);
		expect(calls('idp-globex.test', '/par')).toBe(0);
	});

	test('DPoP is applied to the tenant that asks for it, not to the other', async () => {
		const r = start(
			['acme', 'globex'],
			{},
			{
				globex: { dpop: true },
			},
		);
		const { connections, fake } = r;
		const auth = core(connections);
		await (await begin(r, auth, 'acme')).run();
		await (await begin(r, auth, 'globex')).run();
		const proof = (host: string) =>
			fake.calls
				.find((call) => call.host === host && call.path === '/token')
				?.headers.has('dpop');
		expect(proof('idp-acme.test')).toBe(false);
		expect(proof('idp-globex.test')).toBe(true);
	});

	test("a connection's fixed step-up is sent and held", async () => {
		const r = start(
			['acme'],
			{},
			{
				acme: { stepUp: { acrValues: ['urn:mfa'] } },
			},
		);
		const { connections } = r;
		const auth = core(connections);
		const { start: begun, run } = await begin(r, auth, 'acme');
		expect(new URL(begun.url).searchParams.get('acr_values')).toBe('urn:mfa');
		const error = await code(run());
		expect(error.code).toBe('SOCIAL_STEP_UP_UNMET');
	});
});

describe('the clock option', () => {
	test('drives the caches only: a stale clock does not make an expired ID token pass', async () => {
		const r = start(['acme'], {
			clock: fixedClock(Date.UTC(2020, 0, 1)),
		});
		const { connections } = r;
		const auth = core(connections);
		expect((await (await begin(r, auth, 'acme')).run()).status).toBe(
			'signedIn',
		);
		const past = Math.floor(Date.now() / 1000) - 3600;
		r.server('acme').claims = { iat: past - 60, exp: past };
		const error = await code((await begin(r, auth, 'acme')).run());
		expect(error.code).toBe('PROVIDER_ERROR');
	});
});
