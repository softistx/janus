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
import { type Context, emailOf } from '../context';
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
	const { clock } = context;
	const { user, name, lifetimeMs } = await checkBeforeInsert(
		context,
		settings,
		keys,
		current,
		input,
	);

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

	// The count after the insert stays as the race guard — two creations
	// racing at the limit both insert, both count the other, and both are
	// refused — so the limit is never exceeded.
	await keys.insertApiKey(record);
	const [after] = await Promise.allSettled([
		checkAfterInsert(context, settings, keys, current, user.id),
	]);
	if (after.status === 'rejected') {
		// No refusal and no outage leaves a standing key nobody holds: the
		// token is only answered below.
		const [revoked] = await Promise.allSettled([
			keys.revokeApiKey(id, clock.now()),
		]);
		if (revoked.status === 'rejected') {
			process.emitWarning(
				`janus: an API key could not be revoked after its creation failed: ${
					revoked.reason instanceof Error
						? revoked.reason.name
						: typeof revoked.reason
				}`,
				{ code: 'JANUS_API_KEY_REVOKE_FAILED' },
			);
		}
		throw after.reason;
	}

	return {
		apiKey: toApiKey(settings.prefix, record),
		token: apiKeyToken(settings.prefix, id, secret),
	};
}

/**
 * Who asks and what for, before anything is written: a session fresh enough
 * whose password is still the user's, a valid name and lifetime, a user who
 * can hold keys, and room under `maxActive`. A user at the limit is refused
 * with no write.
 */
async function checkBeforeInsert(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Principal<{ readonly id: string; readonly type: string }>,
	input: { readonly name: string; readonly lifetime: string | number },
) {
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
	// address and not its inbox must not be able to hold one. A user with no
	// address has nothing to squat, and could never verify one.
	const type = context.config.types.get(user.type);
	if (
		user.emailVerifiedAt === null &&
		type !== undefined &&
		emailOf(type, user.fields) !== null
	) {
		throw new EmailUnverifiedError(`${WHERE}: the e-mail is not verified`, {
			userId,
			userType: user.type,
		});
	}
	checkPasswordHeld(current, user);

	if (
		(await countStanding(keys, user.id, clock.now(), settings.maxActive)) >=
		settings.maxActive
	) {
		throw limitReached(settings, userId);
	}
	return { user, name, lifetimeMs };
}

function limitReached(settings: Settings, userId: string): ApiKeyLimitError {
	return new ApiKeyLimitError(
		`${WHERE}: the user already holds ${settings.maxActive} API keys — revoke one first`,
		{ userId, maxActive: settings.maxActive },
	);
}

/** A password written after the session proved who it is ends its right to a key. */
function checkPasswordHeld(
	current: Principal<{ readonly id: string }>,
	user: {
		readonly id: string;
		readonly password: { readonly updatedAt: Date } | null;
	},
): void {
	const written = user.password?.updatedAt;
	if (
		current.via !== 'apiKey' &&
		written !== undefined &&
		written.getTime() > current.session.authenticatedAt.getTime()
	) {
		throw new StepUpRequiredError(
			`${WHERE}: the password changed since this session proved who it is — sign in or confirm a step-up`,
			{ userId: user.id },
		);
	}
}

/**
 * What can only be known once the key is stored: the limit still holds
 * against a racing creation, the user still can hold a key, and the session
 * still stands. A reset or a first proof that landed since the user was read
 * revoked the sessions first and the keys after, so a session that no longer
 * stands (read again, since a tie in time hides a reset from the password
 * check, and a first proof drops a password there is none to compare) means
 * the key being made is not the user's to keep. The password check stays
 * beside it.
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
	checkPasswordHeld(current, user);
	if (current.via === 'apiKey') return;
	const session = await store.sessions.findSessionByTokenHash(
		hashSecret(current.token),
	);
	if (
		session === null ||
		session.revokedAt !== null ||
		session.expiresAt.getTime() <= clock.now().getTime()
	) {
		throw new StepUpRequiredError(
			`${WHERE}: the session ended while the key was made — sign in again`,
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
