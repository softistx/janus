import { describe, expect, it } from 'bun:test';
import { codeOf, query, refused, tokenRequest } from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import { dpopOf, dpopSetup, holder } from './endpoint-proof.fixtures';

describe('/authorize dpop_jkt (RFC 9449 §10)', () => {
	it('carries the thumbprint to the code, and the exchange needs that key', async () => {
		const env = await dpopSetup();
		const code = await env.newCode({ dpop_jkt: env.key.jkt });
		const stored = await env.store.consumeOAuthCode(
			hashOAuthSecret(code),
			env.clock.now(),
		);
		expect(stored).toMatchObject({
			code: { dpopJkt: env.key.jkt },
		});
		const again = await env.newCode({ dpop_jkt: env.key.jkt });
		const answer = await env.oauth.exchange(
			tokenRequest(again),
			null,
			dpopOf(await env.key.sign()),
		);
		expect(answer.token_type).toBe('DPoP');
	});

	it('refuses another key at the exchange', async () => {
		const env = await dpopSetup();
		const other = await holder(env.clock.now());
		const code = await env.newCode({ dpop_jkt: env.key.jkt });
		expect(
			await refused(
				env.oauth.exchange(
					tokenRequest(code),
					null,
					dpopOf(await other.sign()),
				),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});

	it('refuses a malformed dpop_jkt as invalid_request, redirected', async () => {
		const env = await dpopSetup();
		for (const bad of ['short', `${'a'.repeat(42)}=`, 'a'.repeat(44)]) {
			const error = await refused(
				env.oauth.authorize(query({ dpop_jkt: bad })),
			);
			expect(error).toMatchObject({ code: 'invalid_request' });
			expect(
				new URL((error as { redirectTo: string }).redirectTo).searchParams.get(
					'error',
				),
			).toBe('invalid_request');
		}
	});

	it('ignores dpop_jkt when dpop is unset', async () => {
		const env = await dpopSetup({}, null);
		const { requestId } = await env.oauth.authorize(
			query({ dpop_jkt: 'not-a-thumbprint' }),
		);
		const request = await env.store.findAuthorizationRequest(requestId);
		expect(request).not.toHaveProperty('dpopJkt');
		const { redirectTo } = await env.oauth.approve(env.user, requestId);
		const stored = await env.store.consumeOAuthCode(
			hashOAuthSecret(codeOf(redirectTo)),
			env.clock.now(),
		);
		expect(stored).not.toHaveProperty('code.dpopJkt');
	});

	it('leaves the code without dpopJkt when the request names none', async () => {
		const env = await dpopSetup();
		const code = await env.newCode();
		const stored = await env.store.consumeOAuthCode(
			hashOAuthSecret(code),
			env.clock.now(),
		);
		expect(stored).not.toHaveProperty('code.dpopJkt');
	});
});
