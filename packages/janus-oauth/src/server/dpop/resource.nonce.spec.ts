import { describe, expect, it } from 'bun:test';
import { resource } from '../../../test/flow';
import { boundSetup, proofFor, resourceRequest } from './resource.fixtures';

const options = { resource };

describe('authenticateRequest with DPoP nonces', () => {
	it('asks for the nonce, then accepts the proof that carries it', async () => {
		const env = await boundSetup({ nonce: { secret: 'a-long-enough-secret' } });
		const first = await env.oauth.authenticateRequest(
			resourceRequest('DPoP', env.bound, [await proofFor(env.key, env.bound)]),
			options,
		);
		expect(first).toMatchObject({
			refused: { scheme: 'DPoP', error: 'use_dpop_nonce' },
		});
		const nonce = 'refused' in first ? first.refused.nonce : undefined;
		expect(nonce).toBeString();
		const retry = await env.oauth.authenticateRequest(
			resourceRequest('DPoP', env.bound, [
				await proofFor(env.key, env.bound, { nonce }),
			]),
			options,
		);
		expect(retry).toMatchObject({ ok: { jkt: env.key.jkt } });
	});
});
