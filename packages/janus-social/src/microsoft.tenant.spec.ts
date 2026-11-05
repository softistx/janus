import { beforeEach, describe, expect, test } from 'bun:test';
import { json } from '../test/fake-provider';
import { approved, FLOW } from '../test/oidc-server';
import { microsoft } from './microsoft';
import {
	credentials,
	HOST,
	TENANT,
	useMicrosoftFake,
} from './microsoft.fixtures';

const { fake, account, provider, reasonOf } = useMicrosoftFake();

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
