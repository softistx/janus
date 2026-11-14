import { describe, expect, it } from 'bun:test';
import { collect, rejection } from '../../test/collect';
import { apiKeysSetup } from './flows.fixtures';

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

describe('instrumentJanus() API keys', () => {
	it('traces a key authentication with its way and its key id', async () => {
		const { auth, current } = await apiKeysSetup();
		const { apiKey, token } = await auth.apiKeys.create(current, {
			name: 'CI',
			lifetime: '30d',
		});
		const { spans } = await collect(async () => {
			await auth.authenticate(bearer(token), { apiKey: true });
		});

		const span = spans.find((s) => s.name === 'janus.authenticate');
		expect(span?.attributes).toMatchObject({
			'janus.auth.via': 'apiKey',
			'janus.apiKey.id': apiKey.id,
			'user.id': apiKey.userId,
		});
	});

	it('leaves the way off a session and off an unknown key', async () => {
		const { auth, current } = await apiKeysSetup();
		const { spans } = await collect(async () => {
			await auth.authenticate(bearer(current.token), { apiKey: true });
			await auth.authenticate(bearer('sl_unknown_secret'), { apiKey: true });
		});

		for (const span of spans.filter((s) => s.name === 'janus.authenticate')) {
			expect(span.attributes['janus.auth.via']).toBeUndefined();
			expect(span.attributes['janus.apiKey.id']).toBeUndefined();
		}
	});

	it('writes apiKey.created with the user and the key id, on a create span', async () => {
		const { auth, user, current } = await apiKeysSetup();
		let id = '';
		const { logs, spans } = await collect(async () => {
			const { apiKey } = await auth.apiKeys.create(current, {
				name: 'CI',
				lifetime: '30d',
			});
			id = apiKey.id;
		});

		expect(
			logs
				.filter((l) => l.name === 'janus.apiKey.created')
				.map((l) => l.attributes),
		).toEqual([
			{
				'janus.user.type': 'user',
				'user.id': user.id,
				'janus.apiKey.id': id,
			},
		]);
		expect(
			spans.find((s) => s.name === 'janus.apiKeys.create')?.attributes,
		).toMatchObject({ 'janus.apiKey.id': id });
	});

	it('writes apiKey.revoked with a count of 1 for revoke', async () => {
		const { auth, current } = await apiKeysSetup();
		const { apiKey } = await auth.apiKeys.create(current, {
			name: 'CI',
			lifetime: '30d',
		});
		const { logs } = await collect(async () => {
			await auth.apiKeys.revoke(apiKey.id, { owner: current.user });
		});

		expect(
			logs
				.filter((l) => l.name === 'janus.apiKey.revoked')
				.map((l) => l.attributes),
		).toEqual([
			{
				'janus.user.type': 'user',
				'user.id': current.user.id,
				'janus.apiKey.id': apiKey.id,
				'janus.apiKey.count': 1,
			},
		]);
	});

	it('writes one revoked event with the count for revokeAll, none for zero', async () => {
		const { auth, user, current } = await apiKeysSetup();
		for (const name of ['a', 'b', 'c']) {
			await auth.apiKeys.create(current, { name, lifetime: '30d' });
		}
		const { logs } = await collect(async () => {
			await auth.apiKeys.revokeAll(user);
			await auth.apiKeys.revokeAll(user);
		});

		expect(
			logs
				.filter((l) => l.name === 'janus.apiKey.revoked')
				.map((l) => l.attributes),
		).toEqual([
			{
				'janus.user.type': 'user',
				'user.id': user.id,
				'janus.apiKey.count': 3,
			},
		]);
	});

	it('writes nothing for a revoke of an unknown key', async () => {
		const { auth } = await apiKeysSetup();
		const { logs } = await collect(async () => {
			await rejection(auth.apiKeys.revoke('not-a-key'));
		});

		expect(logs.some((l) => l.name.startsWith('janus.apiKey.'))).toBe(false);
	});

	it('writes a revoked event of count 1 for each revoke of the same key', async () => {
		const { auth, current } = await apiKeysSetup();
		const { apiKey } = await auth.apiKeys.create(current, {
			name: 'CI',
			lifetime: '30d',
		});
		const { logs } = await collect(async () => {
			await auth.apiKeys.revoke(apiKey.id);
			await auth.apiKeys.revoke(apiKey.id);
		});

		const revoked = logs.filter((l) => l.name === 'janus.apiKey.revoked');
		expect(revoked.map((l) => l.attributes['janus.apiKey.count'])).toEqual([
			1, 1,
		]);
	});

	it("refuses a revoke with another user's owner and writes no api-key event", async () => {
		const { auth, current } = await apiKeysSetup();
		const { apiKey } = await auth.apiKeys.create(current, {
			name: 'CI',
			lifetime: '30d',
		});
		const other = await auth.signUp({
			email: 'grace@example.test',
			password: 'correct horse battery',
		});
		const { logs } = await collect(async () => {
			const error = await rejection(
				auth.apiKeys.revoke(apiKey.id, { owner: other.user }),
			);
			expect(error).toBeDefined();
		});

		expect(logs.some((l) => l.name.startsWith('janus.apiKey.'))).toBe(false);
	});

	it('writes one revoked event with the count for revokeAllBound', async () => {
		const { auth, user, current } = await apiKeysSetup();
		const bound = { type: 'workspace', id: 'w1' };
		for (const name of ['a', 'b']) {
			await auth.apiKeys.create(current, { name, lifetime: '30d', bound });
		}
		await auth.apiKeys.create(current, { name: 'free', lifetime: '30d' });
		const { logs } = await collect(async () => {
			await auth.apiKeys.revokeAllBound(user, bound);
		});

		expect(
			logs
				.filter((l) => l.name === 'janus.apiKey.revoked')
				.map((l) => l.attributes),
		).toEqual([
			{
				'janus.user.type': 'user',
				'user.id': user.id,
				'janus.apiKey.count': 2,
			},
		]);
	});

	it('never carries the token, the secret or the hash', async () => {
		const { auth, user, current } = await apiKeysSetup();
		let token = '';
		let hint = '';
		const { all } = await collect(async () => {
			const created = await auth.apiKeys.create(current, {
				name: 'secret-name-that-must-not-leak',
				lifetime: '30d',
				scopes: ['scope-that-must-not-leak'],
			});
			token = created.token;
			hint = created.apiKey.hint;
			await auth.authenticate(bearer(token), { apiKey: true });
			await auth.apiKeys.revoke(created.apiKey.id, { owner: user });
			await auth.apiKeys.revokeAll(user);
		});

		const [, id, secret] = /^sl_([^_]+)_(.+)$/.exec(token) ?? [];
		const written = JSON.stringify(all);
		expect(secret).toBeTruthy();
		expect(id).toBeTruthy();
		for (const leaked of [
			token,
			token.slice(3),
			hint,
			secret as string,
			'secret-name-that-must-not-leak',
			'scope-that-must-not-leak',
		]) {
			expect(written).not.toContain(leaked);
		}
		// Not the hash of the secret either.
		const { createHash } = await import('node:crypto');
		for (const algorithm of ['sha256', 'sha512']) {
			expect(written).not.toContain(
				createHash(algorithm)
					.update(secret as string)
					.digest('hex'),
			);
		}
	});
});
