import { describe, expect, it } from 'bun:test';
import { refused } from '../../../test/flow';
import { exchangeEnv, pair, without } from './exchange.fixtures';
import { resolveSubject } from './subject';
import { ACCESS_TOKEN_TYPE } from './token-pair';

describe('resolveSubject', () => {
	it('resolves a live access token to its record and grant', async () => {
		const env = await exchangeEnv();
		const { token, grantId } = await env.issue();
		const found = await resolveSubject(env.ctx, pair(token));
		expect(found.token.userId).toBe(env.ada.id);
		expect(found.grant.id).toBe(grantId);
		expect(found.scopes).toEqual(['read', 'write']);
	});

	it('refuses a missing subject_token with invalid_request', async () => {
		const env = await exchangeEnv();
		expect(await refused(resolveSubject(env.ctx, {}))).toMatchObject({
			code: 'invalid_request',
		});
	});

	it('refuses a subject_token without its type, and a type without its token', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue();
		expect(
			await refused(
				resolveSubject(env.ctx, without(pair(token), 'subject_token_type')),
			),
		).toMatchObject({ code: 'invalid_request' });
		expect(
			await refused(
				resolveSubject(env.ctx, without(pair(token), 'subject_token')),
			),
		).toMatchObject({ code: 'invalid_request' });
	});

	it('refuses any type but the access-token URN with invalid_request', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue();
		for (const type of [
			'urn:ietf:params:oauth:token-type:refresh_token',
			'urn:ietf:params:oauth:token-type:id_token',
			'urn:ietf:params:oauth:token-type:jwt',
			'access_token',
		]) {
			expect(
				await refused(
					resolveSubject(env.ctx, pair(token, undefined, { subject: type })),
				),
			).toMatchObject({ code: 'invalid_request' });
		}
	});

	it('refuses a repeated subject_token with invalid_request', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue();
		const params = new URLSearchParams([
			['subject_token', token],
			['subject_token', token],
			['subject_token_type', ACCESS_TOKEN_TYPE],
		]);
		expect(await refused(resolveSubject(env.ctx, params))).toMatchObject({
			code: 'invalid_request',
		});
	});

	it('refuses an unknown token with invalid_grant, never echoing it', async () => {
		const env = await exchangeEnv();
		const error = await refused(
			resolveSubject(env.ctx, pair('not-a-token-9f2')),
		);
		expect(error).toMatchObject({ code: 'invalid_grant' });
		expect(String((error as Error).message)).not.toContain('not-a-token-9f2');
	});

	it('refuses a lapsed token with invalid_grant', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue();
		env.clock.advance(3_600_000);
		expect(await refused(resolveSubject(env.ctx, pair(token)))).toMatchObject({
			code: 'invalid_grant',
		});
	});

	it('refuses a revoked token with invalid_grant', async () => {
		const env = await exchangeEnv();
		const { token, grantId } = await env.issue();
		await env.store.revokeGrant(grantId, env.clock.now());
		expect(await refused(resolveSubject(env.ctx, pair(token)))).toMatchObject({
			code: 'invalid_grant',
		});
	});
});
