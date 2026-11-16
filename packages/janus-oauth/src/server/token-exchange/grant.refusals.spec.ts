import { describe, expect, it } from 'bun:test';
import {
	clientId,
	confidentialId,
	confidentialSecret,
	otherResource,
	refused,
	setup,
} from '../../../test/flow';
import { TOKEN_EXCHANGE_GRANT } from '../../store/types';
import {
	exchanger,
	exchangerId,
	type PolicySpec,
	policyOption,
	withExchanger,
} from './grant.fixtures';

async function wire(answer?: PolicySpec) {
	return withExchanger(setup({ tokenExchange: policyOption(answer) }));
}

/** The error an exchange of a fresh subject token is refused with, and that nothing was stored. */
async function refusal(
	answer: PolicySpec | undefined,
	extra: Readonly<Record<string, string | undefined>> = {},
	options: Parameters<Awaited<ReturnType<typeof wire>>['exchange']>[2] = {},
) {
	const env = await wire(answer);
	const { token } = await env.issue();
	const before = env.insertions();
	const error = await refused(env.exchange(token, extra, options));
	expect(env.insertions()).toBe(before);
	return error;
}

describe('the token exchange grant: the client and the server', () => {
	it('is unsupported_grant_type on a server without tokenExchange', async () => {
		const env = await withExchanger(setup());
		const { token } = await env.issue();
		expect(await refused(env.exchange(token))).toMatchObject({
			code: 'unsupported_grant_type',
		});
	});

	it('is invalid_client without credentials or with a wrong secret', async () => {
		for (const credentials of [
			null,
			{ ...exchanger, clientSecret: 'not-the-secret' },
		]) {
			expect(
				await refusal(undefined, { client_id: exchangerId }, { credentials }),
			).toMatchObject({
				code: 'invalid_client',
			});
		}
	});

	it('is invalid_client for a public client, even one that lists the grant', async () => {
		const env = await wire();
		const { token } = await env.issue();
		const stored = await env.store.findClient(clientId);
		await env.store.upsertClient({
			...(stored as NonNullable<typeof stored>),
			grantTypes: [TOKEN_EXCHANGE_GRANT],
		});
		const error = await refused(
			env.oauth.exchange(
				{
					grant_type: TOKEN_EXCHANGE_GRANT,
					client_id: clientId,
					subject_token: token,
					subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
				},
				null,
			),
		);
		expect(error).toMatchObject({ code: 'invalid_client' });
		expect(env.insertions()).toBe(1);
	});

	it('is unauthorized_client for a confidential client that does not list the grant', async () => {
		const env = await wire();
		const { token } = await env.issue();
		const before = env.insertions();
		const error = await refused(
			env.exchange(
				token,
				{},
				{
					credentials: {
						clientId: confidentialId,
						clientSecret: confidentialSecret,
					},
				},
			),
		);
		expect(error).toMatchObject({ code: 'unauthorized_client' });
		expect(env.insertions()).toBe(before);
	});
});

describe('the token exchange grant: the request', () => {
	it('is invalid_request for a requested_token_type other than the access-token URN', async () => {
		expect(
			await refusal(undefined, {
				requested_token_type: 'urn:ietf:params:oauth:token-type:jwt',
			}),
		).toMatchObject({ code: 'invalid_request' });
	});

	it('is access_denied when the policy answers null', async () => {
		expect(await refusal(null)).toMatchObject({ code: 'access_denied' });
	});

	it('is a TypeError when the policy answers an unknown mode', async () => {
		const error = await refusal({ mode: 'sudo' } as never);
		expect(error).toBeInstanceOf(TypeError);
	});

	it('is a TypeError when the policy answers scopes that are not a list', async () => {
		for (const scopes of ['read', { includes: () => true }, ['read', 1]]) {
			const error = await refusal({ mode: 'delegation', scopes } as never);
			expect(error).toBeInstanceOf(TypeError);
		}
	});

	it('is invalid_scope for a scope the subject token does not hold', async () => {
		expect(await refusal(undefined, { scope: 'read admin' })).toMatchObject({
			code: 'invalid_scope',
		});
	});

	it('is invalid_scope when the target resource offers none of the scopes', async () => {
		expect(
			await refusal(undefined, { scope: 'write', resource: otherResource }),
		).toMatchObject({ code: 'invalid_scope' });
	});

	it("is invalid_scope when the policy's scopes leave nothing", async () => {
		expect(
			await refusal({ mode: 'delegation', scopes: ['admin'] }),
		).toMatchObject({ code: 'invalid_scope' });
	});

	it('is invalid_target for an unknown resource or audience, or for two that differ', async () => {
		for (const extra of [
			{ resource: 'https://elsewhere.example.test/api' },
			{ audience: 'https://elsewhere.example.test/api' },
			{ resource: otherResource, audience: 'https://api.example.test/mcp' },
		]) {
			expect(await refusal(undefined, extra)).toMatchObject({
				code: 'invalid_target',
			});
		}
	});

	it('is invalid_request without a subject token', async () => {
		const env = await wire();
		expect(await refused(env.exchange(undefined))).toMatchObject({
			code: 'invalid_request',
		});
	});
});

describe('the token exchange grant: a subject that lapses mid-exchange', () => {
	it('is invalid_grant when the subject expires between its check and the minting, and stores nothing', async () => {
		const env = await withExchanger(
			setup({
				tokenExchange: {
					policy: () => {
						env.clock.advance(2 * 3_600_000);
						return { mode: 'delegation' as const };
					},
				},
			}),
		);
		const { token } = await env.issue();
		const before = env.insertions();
		const error = await refused(env.exchange(token));
		expect(error).toMatchObject({ code: 'invalid_grant' });
		expect(env.insertions()).toBe(before);
	});
});
