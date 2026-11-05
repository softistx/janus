import { describe, expect, test } from 'bun:test';
import { approved, FLOW } from '../test/oidc-server';
import { microsoft } from './microsoft';
import {
	credentials,
	HOST,
	TENANT,
	useMicrosoftFake,
} from './microsoft.fixtures';
import { CONSUMERS_TENANT } from './microsoft-tenant';

const { fake, account, provider, reasonOf } = useMicrosoftFake();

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
