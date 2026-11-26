/** What `apiKeys.create` checks, before the insert and once the key is stored. */

import {
	ApiKeyInvalidError,
	ApiKeyLimitError,
	EmailUnverifiedError,
	NotFoundError,
	StepUpRequiredError,
	UserInactiveError,
} from '../../../errors/janus-error';
import { isStorable } from '../../../stores/storable';
import { parseDuration } from '../../../time/duration';
import type { ResolvedConfig } from '../../config';
import { type Context, emailOf } from '../../context';
import type { ApiKeyStore } from '../../port/types';
import { hashSecret } from '../../secrets';
import { assertFresh } from '../../sessions/fresh';
import { pastAbsolute } from '../../sessions/standing';
import type { CreateApiKeyInput, Principal } from '../../types';
import { countStanding } from '../count';
import { boundMethods, checkBound, checkScopes } from '../shape';

const NAME_MAX = 100;
export const WHERE = 'apiKeys.create';

export type Settings = NonNullable<ResolvedConfig['apiKeys']>;

/** What `create` takes, degenericised. */
export type CreateInput = CreateApiKeyInput<string | number>;

/**
 * Who asks and what for, before anything is written: a session fresh enough
 * whose password is still the user's, a valid name and lifetime, a user who
 * can hold keys, and room under `maxActive`. A user at the limit is refused
 * with no write.
 */
export async function checkBeforeInsert(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Principal<{ readonly id: string; readonly type: string }>,
	input: CreateInput,
) {
	const { clock } = context;
	const userId = refOf(current);
	assertFreshCreator(context, settings, current);

	const name = checkName(input?.name);
	const lifetimeMs = checkLifetime(settings, input?.lifetime);
	const scopes = checkScopes(input?.scopes, WHERE);
	const bound = checkBound(input?.bound, WHERE);
	// A store that cannot keep a valid restriction is a wiring fault, found
	// before anything is written; a malformed one was refused above, as 400.
	if (scopes !== undefined || bound !== undefined) boundMethods(keys, WHERE);

	const user = await loadCreator(context, settings, current);

	if (
		(await countStanding(keys, user.id, clock.now(), settings.maxActive)) >=
		settings.maxActive
	) {
		throw limitReached(settings, userId);
	}
	return {
		user,
		name,
		lifetimeMs,
		// Absent rather than `null`: an unscoped, unbound key is stored exactly
		// as before these fields existed.
		extra: {
			...(scopes === undefined ? {} : { scopes }),
			...(bound === undefined ? {} : { bound }),
		},
	};
}

/** A session fresh enough: a key never is, and a stale session needs a step-up. */
export function assertFreshCreator(
	context: Context,
	settings: Settings,
	current: Principal<{ readonly id: string; readonly type: string }>,
	where: string = WHERE,
): void {
	const userId = refOf(current);
	// A key never proves who anyone is, so it is never fresh.
	if ((current as { readonly via: string }).via !== 'session') {
		throw new StepUpRequiredError(
			`${where}: an API key cannot create a key — it is never fresh; sign in or confirm a step-up`,
			{ userId, reason: 'apiKey' },
		);
	}
	assertFresh(
		{
			authenticatedAt: (current as { session: { authenticatedAt: Date } })
				.session.authenticatedAt,
			userId,
		},
		settings.freshWithinMs,
		context.clock,
	);
}

/** The creating user, read again: active, able to hold keys, e-mail proved, password still the one the session proved. */
export async function loadCreator(
	context: Context,
	settings: Settings,
	current: Principal<{ readonly id: string; readonly type: string }>,
	where: string = WHERE,
) {
	const { store } = context;
	const userId = refOf(current);
	// Read again: the object in hand may be older than the user's state.
	const user = await store.users.findUser(userId);
	if (user === null || !settings.types.has(user.type)) {
		throw new NotFoundError(`${where}: no such user can hold API keys`, {
			userId,
		});
	}
	if (!user.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, { userId });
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
		throw new EmailUnverifiedError(`${where}: the e-mail is not verified`, {
			userId,
			userType: user.type,
		});
	}
	checkPasswordHeld(current, user, where);
	return user;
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
	where: string = WHERE,
): void {
	const written = user.password?.updatedAt;
	if (
		current.via !== 'apiKey' &&
		written !== undefined &&
		written.getTime() > current.session.authenticatedAt.getTime()
	) {
		throw new StepUpRequiredError(
			`${where}: the password changed since this session proved who it is — sign in or confirm a step-up`,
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
export async function checkAfterInsert(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Principal<{ readonly id: string; readonly type: string }>,
	userId: string,
): Promise<void> {
	const { clock } = context;
	const standing = await countStanding(
		keys,
		userId,
		clock.now(),
		settings.maxActive + 1,
	);
	if (standing > settings.maxActive) throw limitReached(settings, userId);
	await checkCreatorStands(context, current, userId);
}

/** The creator is still active with the password the session proved, and the session still stands. */
export async function checkCreatorStands(
	context: Context,
	current: Principal<{ readonly id: string; readonly type: string }>,
	userId: string,
	where: string = WHERE,
): Promise<void> {
	const { store, clock } = context;

	const user = await store.users.findUser(userId);
	if (user === null) {
		throw new NotFoundError(`${where}: no such user can hold API keys`, {
			userId,
		});
	}
	if (!user.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, { userId });
	}
	checkPasswordHeld(current, user, where);
	if (current.via === 'apiKey') return;
	const session = await store.sessions.findSessionByTokenHash(
		hashSecret(current.token),
	);
	if (
		session === null ||
		session.revokedAt !== null ||
		session.expiresAt.getTime() <= clock.now().getTime() ||
		pastAbsolute(
			context.config.types.get(user.type),
			session,
			clock.now().getTime(),
		)
	) {
		throw new StepUpRequiredError(
			`${where}: the session ended while the key was made — sign in again`,
			{ userId },
		);
	}
}

function refOf(current: Principal<{ readonly id: string }>): string {
	const id: unknown = current?.user?.id;
	return typeof id === 'string' ? id : '';
}

export function checkName(name: unknown, where: string = WHERE): string {
	const trimmed = typeof name === 'string' ? name.trim() : '';
	if (trimmed.length < 1 || trimmed.length > NAME_MAX || !isStorable(trimmed)) {
		throw new ApiKeyInvalidError(
			`${where}: name must be 1 to ${NAME_MAX} characters once trimmed`,
			{ field: 'name' },
		);
	}
	return trimmed;
}

export function checkLifetime(
	settings: Settings,
	lifetime: unknown,
	where: string = WHERE,
): number {
	// Read from a request: refused, never thrown as a TypeError, when it is no
	// duration at all.
	const shaped =
		typeof lifetime === 'number'
			? Number.isFinite(lifetime) && lifetime > 0
			: typeof lifetime === 'string' &&
				/^\d+(?:\.\d+)?(?:ms|s|m|h|d)$/.test(lifetime) &&
				Number.parseFloat(lifetime) > 0;
	const ms = shaped ? parseDuration(lifetime as number, where) : Number.NaN;
	if (!settings.lifetimesMs.includes(ms)) {
		throw new ApiKeyInvalidError(
			`${where}: lifetime is not one of the configured lifetimes`,
			{ field: 'lifetime' },
		);
	}
	return ms;
}
