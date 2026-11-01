/** `apiKeys.create`: checks who asks and what for, inserts, then counts. */

import {
	ApiKeyInvalidError,
	ApiKeyLimitError,
	EmailUnverifiedError,
	NotFoundError,
	StepUpRequiredError,
	UserInactiveError,
} from '../../errors/janus-error';
import { mintId } from '../../ids/id';
import { isStorable } from '../../stores/storable';
import { parseDuration } from '../../time/duration';
import type { ResolvedConfig } from '../config';
import type { Context } from '../context';
import type { ApiKeyStore } from '../port/types';
import { hashSecret, mintSecret } from '../secrets';
import { assertFresh } from '../sessions/fresh';
import type { CreatedApiKey, Principal } from '../types';
import { countStanding } from './count';
import { toApiKey } from './to-api-key';
import { apiKeyToken } from './token';

const NAME_MAX = 100;
const WHERE = 'apiKeys.create';

type Settings = NonNullable<ResolvedConfig['apiKeys']>;

export async function createApiKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Principal<{ readonly id: string; readonly type: string }>,
	input: { readonly name: string; readonly lifetime: string | number },
): Promise<CreatedApiKey> {
	const { store, clock } = context;
	const userId = refOf(current);

	// A key never proves who anyone is, so it is never fresh.
	if (current.via === 'apiKey') {
		throw new StepUpRequiredError(
			`${WHERE}: an API key cannot create a key — it is never fresh; sign in or confirm a step-up`,
			{ userId, reason: 'apiKey' },
		);
	}
	assertFresh(
		{ authenticatedAt: current.session.authenticatedAt, userId },
		settings.freshWithinMs,
		clock,
	);

	const name = checkName(input?.name);
	const lifetimeMs = checkLifetime(settings, input?.lifetime);

	// Read again: the object in hand may be older than the user's state.
	const user = await store.users.findUser(userId);
	if (user === null || !settings.types.has(user.type)) {
		throw new NotFoundError(`${WHERE}: no such user can hold API keys`, {
			userId,
		});
	}
	if (!user.active) {
		throw new UserInactiveError(`${WHERE}: the user is inactive`, { userId });
	}
	// A key outlives the session that made it: whoever signed up with an
	// address and not its inbox must not be able to hold one.
	if (user.emailVerifiedAt === null) {
		throw new EmailUnverifiedError(`${WHERE}: the e-mail is not verified`, {
			userId,
			userType: user.type,
		});
	}

	const secret = mintSecret();
	const id = mintId();
	const createdAt = clock.now();
	const record = {
		id,
		userId: user.id,
		name,
		secretHash: hashSecret(secret),
		createdAt,
		expiresAt: new Date(createdAt.getTime() + lifetimeMs),
		lastUsedAt: null,
		revokedAt: null,
	};

	// Counted before inserting: a user at the limit is refused with nothing
	// written. The count after the insert stays as the race guard — two
	// creations racing at the limit both insert, both count the other, and
	// both are refused — so the limit is never exceeded.
	if (
		(await countStanding(keys, user.id, clock.now(), settings.maxActive)) >=
		settings.maxActive
	) {
		throw limitReached(settings, userId);
	}
	await keys.insertApiKey(record);
	try {
		await checkAfterInsert(context, settings, keys, current, user.id);
	} catch (error) {
		// No refusal and no outage leaves a standing key nobody holds: the
		// token is only answered below.
		await keys.revokeApiKey(id, clock.now()).catch(() => undefined);
		throw error;
	}

	return {
		apiKey: toApiKey(settings.prefix, record),
		token: apiKeyToken(settings.prefix, id, secret),
	};
}

function limitReached(settings: Settings, userId: string): ApiKeyLimitError {
	return new ApiKeyLimitError(
		`${WHERE}: the user already holds ${settings.maxActive} API keys — revoke one first`,
		{ userId, maxActive: settings.maxActive },
	);
}

/**
 * What can only be known once the key is stored: the limit still holds against
 * a racing creation, and the password is still the one the session proved
 * (a reset that landed since the user was read has revoked the sessions and
 * the keys, not the key being made).
 */
async function checkAfterInsert(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Principal<{ readonly id: string; readonly type: string }>,
	userId: string,
): Promise<void> {
	const { store, clock } = context;
	const standing = await countStanding(
		keys,
		userId,
		clock.now(),
		settings.maxActive + 1,
	);
	if (standing > settings.maxActive) throw limitReached(settings, userId);

	const user = await store.users.findUser(userId);
	if (user === null) {
		throw new NotFoundError(`${WHERE}: no such user can hold API keys`, {
			userId,
		});
	}
	if (!user.active) {
		throw new UserInactiveError(`${WHERE}: the user is inactive`, { userId });
	}
	const written = user.password?.updatedAt;
	if (
		current.via !== 'apiKey' &&
		written !== undefined &&
		written.getTime() > current.session.authenticatedAt.getTime()
	) {
		throw new StepUpRequiredError(
			`${WHERE}: the password changed since this session proved who it is — sign in or confirm a step-up`,
			{ userId },
		);
	}
}

function refOf(current: Principal<{ readonly id: string }>): string {
	const id: unknown = current?.user?.id;
	return typeof id === 'string' ? id : '';
}

function checkName(name: unknown): string {
	const trimmed = typeof name === 'string' ? name.trim() : '';
	if (trimmed.length < 1 || trimmed.length > NAME_MAX || !isStorable(trimmed)) {
		throw new ApiKeyInvalidError(
			`${WHERE}: name must be 1 to ${NAME_MAX} characters once trimmed`,
			{ field: 'name' },
		);
	}
	return trimmed;
}

function checkLifetime(settings: Settings, lifetime: unknown): number {
	// Read from a request: refused, never thrown as a TypeError, when it is no
	// duration at all.
	const shaped =
		typeof lifetime === 'number'
			? Number.isFinite(lifetime) && lifetime > 0
			: typeof lifetime === 'string' &&
				/^\d+(?:\.\d+)?(?:ms|s|m|h|d)$/.test(lifetime) &&
				Number.parseFloat(lifetime) > 0;
	const ms = shaped ? parseDuration(lifetime as number, WHERE) : Number.NaN;
	if (!settings.lifetimesMs.includes(ms)) {
		throw new ApiKeyInvalidError(
			`${WHERE}: lifetime is not one of the configured lifetimes`,
			{ field: 'lifetime' },
		);
	}
	return ms;
}
