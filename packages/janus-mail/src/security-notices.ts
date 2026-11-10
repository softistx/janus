/**
 * `securityNotices({ mail, user })`: one `janus({ events })` listener that
 * sends the security notices — a password changed or reset, a second factor
 * turned on or off, a recovery code used — to the account they concern.
 *
 * An event names the user by id and carries no address, so `user` reads the
 * recipient back. The notices go out in the account's language; a send that
 * fails throws, and janus reports it as a `JANUS_EVENT_FAILED` warning without
 * failing the flow that raised the event.
 */
import type { UserEvent } from '@softistx/janus';
import { pickLocale, type WantedLocales } from '@softistx/mail';
import type { JanusMail } from './types';

/** The account a notice is sent to, as `user` reads it back. */
export interface SecurityNoticeAccount {
	readonly name: string;
	readonly email: string;
	/** The account's language: picked among the mail's locales, else the fallback. */
	readonly locale?: WantedLocales;
	/**
	 * What is left of the user's recovery codes — read it with
	 * `secondFactor.recoveryCodesLeft`. Needed by `user.recoveryCodeUsed` only:
	 * `null` or absent (the factor is gone) sends no notice.
	 */
	readonly recoveryCodesLeft?: number | null;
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
	 * Writes the time of a recovery code's use, in `locale` (one of the
	 * mail's). Default: the date and time in UTC, long date, with the zone.
	 */
	readonly when?: (at: Date, locale: string) => string;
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
 * Handles `user.passwordChanged` (not a first password, which is a sign-up's
 * own), `user.passwordReset`, `user.secondFactorEnabled`,
 * `user.secondFactorDisabled` and `user.recoveryCodeUsed`; every other event
 * is ignored, so it composes with other listeners.
 */
export function securityNotices<const L extends string>(
	options: SecurityNoticesOptions<L>,
): (event: UserEvent) => Promise<void> {
	const { mail, user } = options;
	if (typeof mail !== 'object' || mail === null) {
		throw new TypeError('securityNotices: mail must be a janusMail()');
	}
	if (typeof user !== 'function') {
		throw new TypeError(
			'securityNotices: user must be a function that reads a user by id',
		);
	}
	const when = options.when ?? defaultWhen;
	const locales: readonly string[] = mail.locales;
	const fallback = locales.includes('en') ? 'en' : (locales[0] ?? 'en');
	return async (event) => {
		switch (event.type) {
			case 'user.passwordChanged':
				// A first password is a sign-up's own: nothing was changed.
				if (event.first === true) return;
				break;
			case 'user.passwordReset':
			case 'user.secondFactorEnabled':
			case 'user.secondFactorDisabled':
			case 'user.recoveryCodeUsed':
				break;
			default:
				return;
		}
		const account = await user(event.userId, event);
		if (account === null || account === undefined) return;
		const to = {
			name: account.name,
			email: account.email,
			locale: account.locale,
		};
		switch (event.type) {
			case 'user.passwordChanged':
			case 'user.passwordReset':
				await mail.passwordChanged(to);
				return;
			case 'user.secondFactorEnabled':
				await mail.twoFactorEnabled(to);
				return;
			case 'user.secondFactorDisabled':
				await mail.twoFactorDisabled(to);
				return;
			default: {
				const left = account.recoveryCodesLeft;
				if (left === null || left === undefined) return;
				const locale = pickLocale(account.locale, locales, fallback);
				await mail.recoveryCodeUsed(to, {
					when: when(event.occurredAt, locale),
					recoveryCodesLeft: left,
				});
			}
		}
	};
}
