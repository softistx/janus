import type { JanusStores, TokenStore } from '@softistx/janus';
import { StoreFailure } from '@softistx/janus';
import type { RedisConnection } from '@softistx/redis';
import type { RedisClient } from 'bun';
import { count, stamp, stampOrEmpty, toToken } from './replies';
import { type Evaluate, ignore, runner } from './runner';
import {
	CONSUME_TOKEN,
	COUNT_ATTEMPT,
	DELETE_USER_TOKENS,
	FIND_TOKEN,
	INSERT_TOKEN,
	SPEND_USER_TOKENS,
} from './scripts';
import { sessionStore } from './session-store';

/** What the stores take besides the connection. */
export interface RedisStoresOptions {
	/**
	 * What every key starts with — `janus:` unless you say otherwise. Two
	 * applications sharing one Redis each take their own.
	 */
	readonly prefix?: string;
}

/** The two slots of `janus()`'s `store` that Redis serves. */
export type RedisStores = Pick<JanusStores, 'sessions' | 'tokens'>;

/**
 * Sessions and one-time tokens, over one Redis, on `@softistx/redis`'s
 * connection. **Users stay in another store**: a user is written once and
 * read on sign-in; a session is read on every request, which is what Redis
 * is for.
 *
 * ```ts
 * const redis = await connectRedis(process.env.REDIS_URL);
 * const auth = janus({
 *   user, password: { login: 'email' }, hasher,
 *   store: { ...createMongoStores(db), ...createRedisStores(redis) },
 * });
 * ```
 *
 * **Redis expires them itself**: every session and token key expires at its
 * own `expiresAt`. So `sessions.deleteExpiredSessions` and
 * `tokens.deleteExpiredTokens` are not implemented, and
 * `auth.collectExpired()` answers `UNSUPPORTED` — there is nothing to
 * collect. **Every method that writes is one Lua script**, atomic as the port
 * asks, so `consumeToken` is never a read and then a write.
 *
 * It creates nothing and needs no schema: the keys are made by the first
 * write.
 */
export function createRedisStores(
	redis: RedisConnection,
	options: RedisStoresOptions = {},
): RedisStores {
	const prefix = options.prefix ?? 'janus:';
	const scripts = scriptsOver(redis.client);
	return {
		sessions: sessionStore(scripts, prefix),
		tokens: tokenStore(scripts, prefix),
	};
}

/**
 * Each script is sent once by its SHA — `EVALSHA` — and in full only when
 * Redis answers `NOSCRIPT`: after a restart, a failover, or a `SCRIPT FLUSH`.
 * Every other error is a failure, and nothing is ever answered as an absence.
 */
function scriptsOver(client: RedisClient): Evaluate {
	const shas = new Map<string, string>();
	const shaOf = (script: string) => {
		let sha = shas.get(script);
		if (sha === undefined) {
			sha = new Bun.CryptoHasher('sha1').update(script).digest('hex');
			shas.set(script, sha);
		}
		return sha;
	};

	return async ({ slot, operation }, script, args) => {
		try {
			try {
				return await client.send('EVALSHA', [shaOf(script), '0', ...args]);
			} catch (error) {
				if (!isNoScript(error)) throw error;
				return await client.send('EVAL', [script, '0', ...args]);
			}
		} catch (error) {
			throw new StoreFailure(
				`${slot}.${operation}: the store could not answer`,
				{ slot, operation, cause: error },
			);
		}
	};
}

function isNoScript(error: unknown): boolean {
	return error instanceof Error && error.message.startsWith('NOSCRIPT');
}

function tokenStore(evaluate: Evaluate, prefix: string): TokenStore {
	const run = runner(evaluate, 'tokens', prefix);

	return {
		insertToken: (record) =>
			run(
				'insertToken',
				INSERT_TOKEN,
				[
					record.tokenHash,
					record.kind,
					record.userId,
					record.address,
					stamp(record.expiresAt),
					stampOrEmpty(record.spentAt),
					stamp(record.createdAt),
					record.codeHash ?? '',
					String(record.attempts),
					(record.amr ?? []).join(' '),
				],
				ignore,
			),

		consumeToken: (tokenHash, kind, at, userId) =>
			run(
				'consumeToken',
				CONSUME_TOKEN,
				[
					tokenHash,
					kind,
					stamp(at),
					userId === undefined ? '0' : '1',
					userId ?? '',
				],
				(reply, call) => toToken(reply, tokenHash, kind, call),
			),

		countAttempt: (tokenHash, kind) =>
			run('countAttempt', COUNT_ATTEMPT, [tokenHash, kind], (reply, call) =>
				toToken(reply, tokenHash, kind, call),
			),

		findToken: (tokenHash, kind) =>
			run('findToken', FIND_TOKEN, [tokenHash, kind], (reply, call) =>
				toToken(reply, tokenHash, kind, call),
			),

		spendUserTokens: (userId, kind, at, except) =>
			run(
				'spendUserTokens',
				SPEND_USER_TOKENS,
				[userId, kind, stamp(at), except ?? ''],
				count,
			),

		deleteUserTokens: (userId) =>
			run('deleteUserTokens', DELETE_USER_TOKENS, [userId], count),
	};
}
