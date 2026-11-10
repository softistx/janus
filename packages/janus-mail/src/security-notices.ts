/**
 * `securityNotices({ mail, user })`: one `janus({ events })` listener that
 * sends the security notices — a password changed or reset, the e-mail
 * changed, a second factor turned on or off, a recovery code used, a new
 * device, a social account or a passkey added or removed — to the account
 * they concern.
 *
 * An event names the user by id and carries no address, so `user` reads the
 * recipient back. The notices go out in the account's language. janus awaits
 * the listener, so the flow waits for the send; a send that fails throws, and
 * janus reports it as a `JANUS_EVENT_FAILED` warning without failing the flow
 * that raised the event.
 */
import type { UserEvent } from '@softistx/janus';
import { pickLocale, type WantedLocales } from '@softistx/mail';
import type { JanusMail } from './types';

/** The account a notice is sent to, as `user` reads it back. */
export interface SecurityNoticeAccount {
	readonly name: string;
	/** The current address: the notices go here, but `user.emailChanged`'s, which names it as the new one. */
	readonly email: string;
	/** The account's language: picked among the mail's locales, else the fallback. */
	readonly locale?: WantedLocales;
	/**
	 * What is left of the user's recovery codes — read it with
	 * `secondFactor.recoveryCodesLeft`. Needed by `user.recoveryCodeUsed`
	 * only: `null` or absent (the factor is gone) sends no notice.
	 */
	readonly recoveryCodesLeft?: number | null;
}

/** Which device signed in, for `user.newDeviceSignedIn`: text in the recipient's locale. */
export interface SecurityNoticeDevice {
	readonly device: string;
	/** Left out when unknown: the e-mail then says "Unknown". */
	readonly location?: string;
}

export interface SecurityNoticesOptions<L extends string = string> {
	/** The `janusMail()` that sends them. */
	readonly mail: JanusMail<L>;
	/**
	 * Reads the recipient of an event. `null` or `undefined` — the user is
	 * gone — sends nothing.
	 */
	readonly user: (
		userId: UserEvent['userId'],
		event: UserEvent,
	) =>
		| SecurityNoticeAccount
		| null
		| undefined
		| Promise<SecurityNoticeAccount | null | undefined>;
	/**
	 * Writes the time of an event (a recovery code used, a new device, a
	 * social account or a passkey added or removed) in `locale`, one of the
	 * mail's. Default: the date and the time in UTC, with the zone.
	 */
	readonly when?: (at: Date, locale: string) => string;
	/**
	 * Says which device signed in, for `user.newDeviceSignedIn`: the event
	 * carries only the session. Without it (or when it answers `null`) that
	 * event sends no notice.
	 */
	readonly device?: (
		event: UserEvent,
		account: SecurityNoticeAccount,
	) =>
		| SecurityNoticeDevice
		| null
		| undefined
		| Promise<SecurityNoticeDevice | null | undefined>;
	/**
	 * The name to show for a social provider, from the application's name for
	 * it on the event (`'google'`). Default: the name with a capital,
	 * "Google".
	 */
	readonly providerLabel?: (provider: string) => string;
}

const defaultWhen = (at: Date, locale: string): string =>
	new Intl.DateTimeFormat(locale, {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'UTC',
		timeZoneName: 'short',
	}).format(at);

const defaultProviderLabel = (provider: string): string =>
	provider.charAt(0).toUpperCase() + provider.slice(1);

/** The events this listener answers; every other one is ignored. */
const HANDLED: ReadonlySet<string> = new Set<UserEvent['type']>([
	'user.passwordChanged',
	'user.passwordReset',
	'user.emailChanged',
	'user.secondFactorEnabled',
	'user.secondFactorDisabled',
	'user.recoveryCodeUsed',
	'user.newDeviceSignedIn',
	'user.socialLinked',
	'user.socialUnlinked',
	'user.passkeyAdded',
	'user.passkeyRemoved',
]);

/**
 * The listener for `janus({ events })`:
 *
 * ```ts
 * const events = securityNotices({
 * 	mail,
 * 	user: async (id) => users.get(id),
 * });
 * ```
 *
 * `user.passwordChanged` (not a first password, which is a sign-up's own) and
 * `user.passwordReset` send `passwordChanged`; `user.emailChanged` tells the
 * former address; `user.secondFactorEnabled` and `user.secondFactorDisabled`
 * send `twoFactorEnabled` and `twoFactorDisabled`; `user.recoveryCodeUsed`
 * sends `recoveryCodeUsed`; `user.newDeviceSignedIn` sends `newSignIn` when
 * `device` says which; the social and passkey events send their notices. Any
 * other event is ignored — `user.passkeyCloneSuspected` and
 * `user.recoveryCodesRegenerated` have no template — so it composes with
 * other listeners.
 */
export function securityNotices<const L extends string>(
	options: SecurityNoticesOptions<L>,
): (event: UserEvent) => Promise<void> {
	const { mail, user } = options;
	if (
		typeof mail !== 'object' ||
		mail === null ||
		typeof mail.passwordChanged !== 'function'
	) {
		throw new TypeError('securityNotices: mail must be a janusMail()');
	}
	if (typeof user !== 'function') {
		throw new TypeError(
			'securityNotices: user must be a function that reads a user by id',
		);
	}
	const when = options.when ?? defaultWhen;
	const providerLabel = options.providerLabel ?? defaultProviderLabel;
	// janusMail's own fallback is `en`, else its first locale; a configured
	// `fallbackLocale` is not exposed on JanusMail, so a time in an
	// unsupported locale is written in this one.
	const locales: readonly string[] = mail.locales;
	const fallback = locales.includes('en') ? 'en' : (locales[0] ?? 'en');

	return async (event) => {
		if (!HANDLED.has(event.type)) return;
		// A first password is a sign-up's own: nothing was changed.
		if (event.type === 'user.passwordChanged' && event.first === true) return;
		const account = await user(event.userId, event);
		if (account === null || account === undefined) return;
		const to = {
			name: account.name,
			email: account.email,
			locale: account.locale,
		};
		const locale = pickLocale(account.locale, locales, fallback);
		const time = when(event.occurredAt, locale);

		switch (event.type) {
			case 'user.passwordChanged':
			case 'user.passwordReset':
				await mail.passwordChanged(to);
				return;
			case 'user.emailChanged':
				// The former inbox is the one an account taker-over has not got.
				if (!event.formerEmail) return;
				await mail.emailChanged({
					name: account.name,
					locale: account.locale,
					formerEmail: event.formerEmail,
					newEmail: account.email,
				});
				return;
			case 'user.secondFactorEnabled':
				await mail.twoFactorEnabled(to);
				return;
			case 'user.secondFactorDisabled':
				await mail.twoFactorDisabled(to);
				return;
			case 'user.recoveryCodeUsed': {
				const left = account.recoveryCodesLeft;
				if (left === null || left === undefined) return;
				await mail.recoveryCodeUsed(to, {
					when: time,
					recoveryCodesLeft: left,
				});
				return;
			}
			case 'user.newDeviceSignedIn': {
				const signedIn = await options.device?.(event, account);
				if (signedIn === null || signedIn === undefined) return;
				await mail.newSignIn(to, {
					device: signedIn.device,
					time,
					...(signedIn.location === undefined
						? {}
						: { location: signedIn.location }),
				});
				return;
			}
			case 'user.socialLinked':
			case 'user.socialUnlinked': {
				if (!event.provider) return;
				const social = { provider: providerLabel(event.provider), when: time };
				await (event.type === 'user.socialLinked'
					? mail.socialLinked(to, social)
					: mail.socialUnlinked(to, social));
				return;
			}
			case 'user.passkeyAdded':
			case 'user.passkeyRemoved': {
				if (!event.passkey) return;
				const passkey = { passkey: { name: event.passkey.name }, when: time };
				await (event.type === 'user.passkeyAdded'
					? mail.passkeyAdded(to, passkey)
					: mail.passkeyRemoved(to, passkey));
				return;
			}
			default:
				return;
		}
	};
}
