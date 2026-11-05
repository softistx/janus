import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { json, startFake } from './fake-provider.fixtures';
import { microsoft } from './microsoft';
import { CONSUMERS_TENANT } from './microsoft-tenant';
import {
	approved,
	FLOW,
	type OidcServer,
	rejection,
	serveOidc,
} from './oidc-server.fixtures';

const HOST = 'login.microsoftonline.com';
const TENANT = '72f988bf-86f1-41af-91ab-2d7cd011db47';
const credentials = {
	clientId: 'ms-client',
	clientSecret: 'ms-secret',
	redirectUri: 'https://app.example.test/auth/microsoft/callback',
};

const fake = startFake();
afterAll(() => fake.close());

let idp: OidcServer;
/** An account of `tid`, whose ID token names that tenant in `iss`, as Microsoft's does. */
function account(tid: string, more: Record<string, unknown> = {}) {
	idp.claims = {
		iss: `https://login.microsoftonline.com/${tid}/v2.0`,
		tid,
		xms_edov: true,
		...more,
	};
}

beforeEach(() => {
	fake.calls.length = 0;
	idp = serveOidc(fake, {
		host: HOST,
		issuer: `https://${HOST}/{tenantid}/v2.0`,
		clientId: 'ms-client',
		discovery: false,
		tokenPath: ['common', 'organizations', 'consumers', TENANT].map(
			(tenant) => `/${tenant}/oauth2/v2.0/token`,
		),
	});
});

const provider = (tenant?: string) =>
	microsoft({
		...credentials,
		fetch: fake.fetch,
		...(tenant === undefined ? {} : { tenant }),
	});

async function reasonOf(run: Promise<unknown>) {
	const error = await rejection(run);
	expect(error).toBeInstanceOf(SocialError);
	return (error as SocialError).reason;
}

describe('microsoft', () => {
	test("sends the visitor to the tenant's endpoint and reads no discovery document", async () => {
		const url = await provider().authorizationUrl(FLOW);
		expect(url.origin + url.pathname).toBe(
			`https://${HOST}/common/oauth2/v2.0/authorize`,
		);
		expect(url.searchParams.get('nonce')).toBe(FLOW.nonce);
		const named = await provider(TENANT).authorizationUrl(FLOW);
		expect(named.pathname).toBe(`/${TENANT}/oauth2/v2.0/authorize`);
		await provider()
			.exchange({ callback: approved(), ...FLOW })
			.catch(() => {});
		expect(fake.calls.some((c) => c.path.includes('well-known'))).toBe(false);
	});

	test("accepts the issuer of the account's own tenant under common", async () => {
		account(TENANT);
		const identity = await provider().exchange({
			callback: approved(),
			...FLOW,
		});
		expect(identity.accountId).toBe('account-1');
		expect(identity.email).toBe('ada@example.test');
	});

	test('accepts a personal account under common', async () => {
		account(CONSUMERS_TENANT);
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW })).accountId,
		).toBe('account-1');
	});

	test('refuses an ID token whose iss is not the issuer of its own tid', async () => {
		account(TENANT, {
			iss: 'https://login.microsoftonline.com/11111111-1111-1111-1111-111111111111/v2.0',
		});
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
		account(TENANT, { iss: 'https://evil.example.test/v2.0' });
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test('refuses a tid that is no tenant id, or is missing', async () => {
		account('not-a-guid');
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
		account(TENANT, { tid: undefined });
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test('holds an account to a tenant it names', async () => {
		account(TENANT);
		expect(
			await reasonOf(
				provider('consumers').exchange({ callback: approved(), ...FLOW }),
			),
		).toBe('refused');
		account(CONSUMERS_TENANT);
		expect(
			await reasonOf(
				provider('organizations').exchange({ callback: approved(), ...FLOW }),
			),
		).toBe('refused');
		expect(
			await reasonOf(
				provider(TENANT).exchange({ callback: approved(), ...FLOW }),
			),
		).toBe('refused');
		account(TENANT);
		expect(
			(await provider(TENANT).exchange({ callback: approved(), ...FLOW }))
				.accountId,
		).toBe('account-1');
		expect(
			(
				await provider('organizations').exchange({
					callback: approved(),
					...FLOW,
				})
			).accountId,
		).toBe('account-1');
		account(CONSUMERS_TENANT);
		expect(
			(await provider('consumers').exchange({ callback: approved(), ...FLOW }))
				.accountId,
		).toBe('account-1');
	});

	test('the e-mail counts only when xms_edov is true', async () => {
		account(TENANT);
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW }))
				.emailVerified,
		).toBe(true);
		account(TENANT, { xms_edov: false });
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW }))
				.emailVerified,
		).toBe(false);
		account(TENANT, { xms_edov: undefined });
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW }))
				.emailVerified,
		).toBe(false);
		account(TENANT, { xms_edov: '1', email_verified: true });
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW }))
				.emailVerified,
		).toBe(false);
	});

	test('an account with no e-mail claim has email null', async () => {
		account(TENANT, { email: undefined });
		const identity = await provider().exchange({
			callback: approved(),
			...FLOW,
		});
		expect(identity.email).toBeNull();
		expect(identity.emailVerified).toBe(false);
	});

	test('a refused code is refused', async () => {
		account(TENANT);
		expect(
			await reasonOf(
				provider().exchange({ callback: approved('bad'), ...FLOW }),
			),
		).toBe('refused');
	});

	test('refuses a tenant it does not know', () => {
		expect(() => microsoft({ ...credentials, tenant: 'a/b' })).toThrow(
			TypeError,
		);
		expect(() => microsoft({ ...credentials, tenant: '' })).toThrow(TypeError);
		expect(() =>
			microsoft({ ...credentials, tenant: 'contoso.onmicrosoft.com' }),
		).not.toThrow();
	});
});

describe('microsoft with a domain tenant', () => {
	const DOMAIN = 'contoso.onmicrosoft.com';
	const route = (guid: string) =>
		fake.on(HOST, `/${DOMAIN}/v2.0/.well-known/openid-configuration`, () =>
			json({ issuer: `https://${HOST}/${guid}/v2.0` }),
		);
	beforeEach(() => {
		fake.on(HOST, `/${DOMAIN}/oauth2/v2.0/token`, (call) =>
			fake.fetch(`https://${HOST}/common/oauth2/v2.0/token`, {
				method: 'POST',
				body: call.form,
			}),
		);
	});

	test("holds the account to the domain's tenant id", async () => {
		route(TENANT);
		account(TENANT);
		expect(
			(await provider(DOMAIN).exchange({ callback: approved(), ...FLOW }))
				.accountId,
		).toBe('account-1');
		account('11111111-1111-1111-1111-111111111111');
		expect(
			await reasonOf(
				provider(DOMAIN).exchange({ callback: approved(), ...FLOW }),
			),
		).toBe('refused');
	});

	test('a lookup that fails or names no tenant id is refused, and not kept', async () => {
		fake.on(HOST, `/${DOMAIN}/v2.0/.well-known/openid-configuration`, () =>
			json({ issuer: 'https://evil.example.test/x/v2.0' }),
		);
		account(TENANT);
		const p = provider(DOMAIN);
		expect(await reasonOf(p.exchange({ callback: approved(), ...FLOW }))).toBe(
			'refused',
		);
		route(TENANT);
		expect(
			(await p.exchange({ callback: approved(), ...FLOW })).accountId,
		).toBe('account-1');
	});

	test('an unreachable lookup is unreachable', async () => {
		account(TENANT);
		const p = microsoft({
			...credentials,
			tenant: DOMAIN,
			fetch: (input, init) =>
				String(input).includes('well-known')
					? Promise.reject(new TypeError('fetch failed'))
					: fake.fetch(input, init),
		});
		expect(await reasonOf(p.exchange({ callback: approved(), ...FLOW }))).toBe(
			'unreachable',
		);
	});
});
