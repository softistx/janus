import { describe, expect, it } from 'bun:test';
import { refused } from '../../../test/flow';
import { exchangeEnv, pair, storeVariant } from './exchange.fixtures';
import { resolveSubject } from './subject';

describe('resolveSubject: no chains', () => {
	it('refuses a subject token that already has an actor with invalid_grant', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue();
		const delegated = await storeVariant(env, token, {
			actor: { sub: 'someone', clientId: 'client-1' },
		});
		expect(
			await refused(resolveSubject(env.ctx, pair(delegated))),
		).toMatchObject({ code: 'invalid_grant' });
	});

	it('accepts the token it was copied from', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue();
		await storeVariant(env, token, {});
		expect((await resolveSubject(env.ctx, pair(token))).token.userId).toBe(
			env.ada.id,
		);
	});
});
