import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import {
	codeOf,
	otherResource,
	query,
	refused,
	resource,
	tokenRequest,
} from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import {
	account,
	detailsSetup,
	payment,
	wire,
} from '../authorization-details.fixtures';
import { type PolicySpec, policyOption, withExchanger } from './grant.fixtures';

/** Both resources declare `payment` and `account`, so a re-target has a valid place to go. */
const schemas = {
	payment: {
		schema: z.looseObject({ type: z.literal('payment') }),
	},
	account: {
		schema: z.looseObject({ type: z.literal('account') }),
	},
};

async function wireUp(
	answer?: PolicySpec,
	scopes: string[] = ['read', 'write'],
) {
	const seen: Parameters<ReturnType<typeof policyOption>['policy']>[0][] = [];
	const base = await detailsSetup(
		{
			tokenExchange: policyOption(answer, seen),
			resources: {
				[resource]: { scopes, authorizationDetails: schemas },
				[otherResource]: { scopes: ['read'] },
			},
		},
		scopes,
	);
	const env = await withExchanger(base);
	/** A subject token of the exchanger's user holding `details` (and `scope`, unless it is `null`). */
	const subject = async (
		details: readonly object[],
		scope: string | null = 'read',
	) => {
		const { requestId } = await base.oauth.authorize(
			query({
				authorization_details:
					details.length === 0 ? undefined : wire(...details),
				scope: scope ?? undefined,
			}),
		);
		const { redirectTo } = await base.oauth.approve(env.owner, requestId);
		const code = codeOf(redirectTo);
		return (await base.oauth.exchange(tokenRequest(code))).access_token;
	};
	const record = (token: string) =>
		env.store.findAccessToken(hashOAuthSecret(token));
	return { ...env, seen, subject, record };
}

describe('the token exchange with authorization details (RFC 9396)', () => {
	it('inherits the subject details on the same resource, and gives them to the policy', async () => {
		const env = await wireUp();
		const answer = await env.exchange(await env.subject([payment, account]));
		expect(answer.authorization_details).toEqual([payment, account]);
		expect(
			(await env.record(answer.access_token))?.authorizationDetails,
		).toEqual([payment, account]);
		expect(env.seen[0]?.subject.authorizationDetails).toEqual([
			payment,
			account,
		]);
		expect(env.seen[0]?.authorizationDetails).toEqual([payment, account]);
	});

	it('leaves the key out when the subject holds none', async () => {
		const env = await wireUp();
		const answer = await env.exchange(await env.subject([]));
		expect(answer).not.toHaveProperty('authorization_details');
		expect(env.seen[0]?.subject.authorizationDetails).toEqual([]);
	});

	it('narrows to the details the policy answers, canonically, and may drop them all', async () => {
		const env = await wireUp(({ authorizationDetails }) => ({
			mode: 'delegation',
			authorizationDetails: authorizationDetails.filter(
				(d) => d.type === 'account',
			),
		}));
		const answer = await env.exchange(await env.subject([payment, account]));
		expect(answer.authorization_details).toEqual([account]);

		const none = await wireUp({ mode: 'delegation', authorizationDetails: [] });
		const dropped = await none.exchange(await none.subject([payment]));
		expect(dropped).not.toHaveProperty('authorization_details');
		expect(dropped.scope).toBe('read');
	});

	it('drops the details on another resource, and tells the policy so', async () => {
		const env = await wireUp();
		const answer = await env.exchange(await env.subject([payment]), {
			resource: otherResource,
		});
		expect(answer).not.toHaveProperty('authorization_details');
		expect((await env.record(answer.access_token))?.authorizationDetails).toBe(
			undefined,
		);
		expect(env.seen[0]?.authorizationDetails).toEqual([]);
		expect(env.seen[0]?.subject.authorizationDetails).toEqual([payment]);
	});

	it('refuses a re-target with nothing else to carry', async () => {
		const env = await wireUp(undefined, []);
		const error = await refused(
			env.exchange(await env.subject([payment], null), {
				resource: otherResource,
			}),
		);
		expect(error).toMatchObject({ code: 'invalid_scope' });
		expect(env.insertions()).toBe(1);
	});

	it('refuses the authorization_details parameter, before anything is read or stored', async () => {
		const env = await wireUp();
		const token = await env.subject([payment]);
		const before = env.insertions();
		const error = await refused(
			env.exchange(token, { authorization_details: wire(payment) }),
		);
		expect(error).toMatchObject({
			code: 'invalid_request',
			message: expect.stringContaining('authorization_details'),
		});
		expect(env.insertions()).toBe(before);
	});

	it('is a TypeError when the policy answers a detail the subject did not hold', async () => {
		const widened = await wireUp({
			mode: 'delegation',
			authorizationDetails: [payment, account],
		});
		const token = await widened.subject([payment]);
		const before = widened.insertions();
		await expect(widened.exchange(token)).rejects.toThrow(TypeError);
		expect(widened.insertions()).toBe(before);

		const retargeted = await wireUp({
			mode: 'delegation',
			authorizationDetails: [payment],
		});
		await expect(
			retargeted.exchange(await retargeted.subject([payment]), {
				resource: otherResource,
			}),
		).rejects.toThrow(TypeError);
	});

	it('is a TypeError when the policy answers details that are not a list of objects', async () => {
		for (const bad of ['"payment"', '{"type":"payment"}', '["payment"]']) {
			const env = await wireUp(
				JSON.parse(`{"mode":"delegation","authorizationDetails":${bad}}`),
			);
			await expect(env.exchange(await env.subject([payment]))).rejects.toThrow(
				'tokenExchange.policy answered authorizationDetails that is not a list of objects',
			);
		}
	});

	it('mints a details-only token when the policy answers scopes: []', async () => {
		const env = await wireUp({ mode: 'delegation', scopes: [] });
		const answer = await env.exchange(await env.subject([payment]));
		expect(answer.authorization_details).toEqual([payment]);
		expect(answer.scope).toBe('');
		expect((await env.record(answer.access_token))?.scopes).toEqual([]);
	});

	it('exchanges a token that holds details alone, for the same resource', async () => {
		const env = await wireUp(undefined, []);
		const answer = await env.exchange(await env.subject([payment], null));
		expect(answer.authorization_details).toEqual([payment]);
		expect(answer.scope).toBe('');
		expect(env.seen[0]?.scopes).toEqual([]);
		expect((await env.record(answer.access_token))?.scopes).toEqual([]);
	});

	it('refuses a scope a details-only subject does not hold', async () => {
		const env = await wireUp(undefined, []);
		const error = await refused(
			env.exchange(await env.subject([payment], null), { scope: 'read' }),
		);
		expect(error).toMatchObject({ code: 'invalid_scope' });
	});
});
