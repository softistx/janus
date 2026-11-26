import type { Id } from '../ids/id';
import { keysRevoked } from './api-keys/events';
import type { Context } from './context';
import { endEach, endWhatThePasswordOpened } from './password-written';

/**
 * What a session of whoever held the account left waiting, each a token
 * that completes with no session: a `changeEmail` link in their own inbox
 * would move the proved account to their address, a link flow would attach
 * their social account, a passkey registration their passkey.
 */
const LEFT_WAITING = [
	'changeEmail',
	'socialFlow',
	'passkeyRegistration',
	'stepUp',
] as const;

/**
 * Every session of the user revoked, then every API key — whoever signed up
 * with the address may have made keys with their password, whatever
 * `revokeOnPasswordReset` says — and what their password opened spent, then
 * what their sessions left waiting ({@link LEFT_WAITING}).
 */
export async function endWhatTheSquatterOpened(
	context: Context,
	user: { readonly id: Id; readonly type: string },
): Promise<void> {
	const userId = user.id;
	await endEach([
		() =>
			context.store.sessions.revokeUserSessions(userId, context.clock.now()),
		async () => {
			const at = context.clock.now();
			const count = await context.apiKeys?.revokeUserApiKeys(userId, at);
			await keysRevoked(context, user, at, count ?? 0);
		},
		() => endWhatThePasswordOpened(context, userId),
		...LEFT_WAITING.map(
			(kind) => () =>
				context.store.tokens.spendUserTokens(userId, kind, context.clock.now()),
		),
	]);
}
