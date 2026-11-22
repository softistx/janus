import { afterEach, describe, expect, test } from 'bun:test';
import type { SocialError } from '@softistx/janus';
import { json } from '../../test/fake-provider';
import { rejection } from '../../test/oidc-server';
import { begin, core, rig } from './oidc-connections.fixtures';

let current: ReturnType<typeof rig> | undefined;
const start = (optIn: boolean) => {
	current = rig(
		['acme'],
		{},
		{ acme: optIn ? { userinfo: true } : {} },
		[],
		['acme'],
	);
	return current;
};
afterEach(() => current?.close());

const HOST = 'idp-acme.test';

async function signIn(r: ReturnType<typeof rig>) {
	const auth = core(r.connections);
	const flow = await begin(r, auth, 'acme');
	return flow.run();
}

describe('the userinfo fallback', () => {
	test('fills an e-mail the ID token lacks, under the usual trust policy', async () => {
		const r = start(true);
		r.server('acme').claims = { email: undefined, email_verified: undefined };
		r.server('acme').userinfo = {
			email: 'ada@acme.test',
			email_verified: true,
		};
		const result = await signIn(r);
		expect(result.status).toBe('signedIn');
		expect(r.calls(HOST, '/userinfo')).toBe(1);
		const user = (result as unknown as { user: { email: string } }).user;
		expect(user.email).toBe('ada@acme.test');
	});

	test('the ID token wins for a claim both carry', async () => {
		const r = start(true);
		r.server('acme').claims = {
			...r.server('acme').claims,
			name: 'From Token',
		};
		r.server('acme').userinfo = { name: 'From Userinfo' };
		const result = (await signIn(r)) as unknown as { user: { name: string } };
		expect(result.user.name).toBe('From Token');
	});

	test('only the mapped claims are merged', async () => {
		const r = start(true);
		r.table.set('acme', {
			...(r.table.get('acme') as object),
			claims: { name: 'display_name' },
		});
		r.server('acme').claims = { ...r.server('acme').claims, name: undefined };
		r.server('acme').userinfo = { name: 'Unmapped Name' };
		const result = (await signIn(r)) as unknown as { user: { name: string } };
		expect(result.user.name).not.toBe('Unmapped Name');
	});

	test('A: an e-mail from the ID token is not vouched for by userinfo about another address', async () => {
		const r = start(true);
		r.table.set('acme', {
			...(r.table.get('acme') as object),
			emailTrust: 'claim',
		});
		r.server('acme').claims = {
			email: 'victim@acme.test',
			email_verified: undefined,
		};
		r.server('acme').userinfo = {
			email: 'attacker@acme.test',
			email_verified: true,
		};
		const error = (await rejection(signIn(r))) as SocialError;
		expect(error.code).toBe('EMAIL_UNVERIFIED');
	});

	test('B: a lone ID token flag does not vouch for the address userinfo supplies', async () => {
		const r = start(true);
		r.table.set('acme', {
			...(r.table.get('acme') as object),
			emailTrust: 'claim',
		});
		r.server('acme').claims = { email: undefined, email_verified: true };
		r.server('acme').userinfo = {
			email: 'other@acme.test',
			email_verified: false,
		};
		const error = (await rejection(signIn(r))) as SocialError;
		expect(error.code).toBe('EMAIL_UNVERIFIED');
	});

	test("B': a lone ID token flag is ignored when userinfo sends an address and no flag", async () => {
		for (const emailTrust of ['claim', 'claimAndDomain']) {
			const r = start(true);
			r.table.set('acme', {
				...(r.table.get('acme') as object),
				emailTrust,
			});
			r.server('acme').claims = { email: undefined, email_verified: true };
			r.server('acme').userinfo = { email: 'other@acme.test' };
			const error = (await rejection(signIn(r))) as SocialError;
			expect(error.code).toBe('EMAIL_UNVERIFIED');
			r.close();
		}
	});

	test('userinfo vouches for the ID token address when it names the same one', async () => {
		const r = start(true);
		r.table.set('acme', {
			...(r.table.get('acme') as object),
			emailTrust: 'claim',
		});
		r.server('acme').claims = {
			email: 'ada@acme.test',
			email_verified: undefined,
		};
		r.server('acme').userinfo = {
			email: 'ada@ACME.test',
			email_verified: true,
		};
		expect((await signIn(r)).status).toBe('signedIn');
	});

	test('a sub that differs from the ID token is refused', async () => {
		const r = start(true);
		r.server('acme').userinfo = { sub: 'someone-else', email: 'eve@acme.test' };
		const error = (await rejection(signIn(r))) as SocialError;
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(error.reason).toBe('refused');
	});

	test('a userinfo answer without sub is refused', async () => {
		const r = start(true);
		r.server('acme').userinfoAnswer = json({ email: 'ada@acme.test' });
		const error = (await rejection(signIn(r))) as SocialError;
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(error.reason).toBe('refused');
	});

	test('the endpoint is not called without the flag', async () => {
		const r = start(false);
		r.server('acme').claims = { email: undefined, email_verified: undefined };
		r.server('acme').userinfo = { email: 'ada@acme.test' };
		// The ID token has no e-mail and nothing fills it: no account is created.
		const error = (await rejection(signIn(r))) as SocialError;
		expect(error.code).toBe('EMAIL_UNVERIFIED');
		expect(r.calls(HOST, '/userinfo')).toBe(0);
	});

	test('a failing endpoint throws PROVIDER_ERROR, never a silent skip', async () => {
		const r = start(true);
		r.server('acme').userinfoAnswer = json({ error: 'server_error' }, 500);
		const error = (await rejection(signIn(r))) as SocialError;
		expect(error.code).toBe('PROVIDER_ERROR');
	});

	test('a rejected access token throws PROVIDER_ERROR', async () => {
		const r = start(true);
		r.server('acme').userinfoAnswer = json({ error: 'invalid_token' }, 401);
		const error = (await rejection(signIn(r))) as SocialError;
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(error.reason).toBe('refused');
	});

	test('a provider without a userinfo endpoint is refused at the sign-in', async () => {
		current = rig(['acme'], {}, { acme: { userinfo: true } });
		const error = (await rejection(signIn(current))) as SocialError;
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(error.reason).toBe('refused');
		expect(error.message).not.toContain('http');
	});

	test('the failure carries neither the access token nor the answer', async () => {
		const r = start(true);
		r.server('acme').userinfo = { sub: 'someone-else' };
		const error = (await rejection(signIn(r))) as SocialError;
		expect(JSON.stringify([error.message, error.cause])).not.toContain(
			'access-token-1',
		);
	});
});
