import { describe, expect, it } from 'bun:test';
import { refused, tokenRequest } from '../../../test/flow';
import { createMemoryOAuthStore } from '../../store/memory';
import { dpopOf, dpopSetup, holder } from './endpoint-proof.fixtures';

const epoch = new Date(Date.UTC(2026, 10, 3));

/** A store that hands the code back as if `/authorize` had recorded `dpopJkt`. */
function withCodeKey(dpopJkt: string) {
	const store = createMemoryOAuthStore();
	const consume = store.consumeOAuthCode.bind(store);
	store.consumeOAuthCode = async (hash, now) => {
		const result = await consume(hash, now);
		return result.status === 'absent'
			? result
			: { ...result, code: { ...result.code, dpopJkt } };
	};
	return store;
}

describe('token endpoint DPoP: the code carries a key', () => {
	it('accepts the proof of that key', async () => {
		const key = await holder(epoch);
		const env = await dpopSetup({ store: withCodeKey(key.jkt) });
		const answer = await env.oauth.exchange(
			tokenRequest(await env.newCode()),
			null,
			dpopOf(await key.sign()),
		);
		expect(answer.token_type).toBe('DPoP');
	});

	it('refuses another key, and the code is spent anyway', async () => {
		const key = await holder(epoch);
		const env = await dpopSetup({ store: withCodeKey(key.jkt) });
		const code = await env.newCode();
		expect(
			await refused(
				env.oauth.exchange(
					tokenRequest(code),
					null,
					dpopOf(await env.key.sign()),
				),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
		expect(
			await refused(
				env.oauth.exchange(tokenRequest(code), null, dpopOf(await key.sign())),
			),
		).toMatchObject({ code: 'invalid_grant' });
	});

	it('refuses a request without a proof', async () => {
		const key = await holder(epoch);
		const env = await dpopSetup({ store: withCodeKey(key.jkt) });
		expect(
			await refused(
				env.oauth.exchange(tokenRequest(await env.newCode()), null),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});
});

describe('token endpoint DPoP: a store that drops jkt', () => {
	it('is a TypeError naming the store, not a silent Bearer downgrade', async () => {
		const store = createMemoryOAuthStore();
		const find = store.findAccessToken.bind(store);
		store.findAccessToken = async (hash) => {
			const record = await find(hash);
			if (record === null) return null;
			const { jkt: _dropped, ...rest } = record;
			return rest;
		};
		const env = await dpopSetup({ store });
		const error = await refused(
			env.oauth.exchange(
				tokenRequest(await env.newCode()),
				null,
				dpopOf(await env.key.sign()),
			),
		);
		expect(error).toBeInstanceOf(TypeError);
		expect((error as Error).message).toContain('dropped the jkt');
		expect((error as Error).message).toContain('OAuthStore');
	});
});
