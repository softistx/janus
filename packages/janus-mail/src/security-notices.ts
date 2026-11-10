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

/** What a case reads: the recipient, `mail` and the options; `time` writes the event's time, called only by the cases that use it. */
interface Notice {
	readonly mail: JanusMail<string>;
	readonly options: SecurityNoticesOptions<string>;
	readonly account: SecurityNoticeAccount;
	/** The recipient, as `mail`'s functions take it. */
	readonly to: {
		readonly name: string;
		readonly email: string;
		readonly locale: WantedLocales | undefined;
	};
	readonly time: () => string;
}

const passwordChanged = async (
	_event: UserEvent,
	{ mail, to }: Notice,
): Promise<void> => {
	await mail.passwordChanged(to);
};

const emailChanged = async (
	event: UserEvent,
	{ mail, account }: Notice,
): Promise<void> => {
	// The former inbox is the one an account taker-over has not got.
	if (!event.formerEmail) return;
	await mail.emailChanged({
		name: account.name,
		locale: account.locale,
		formerEmail: event.formerEmail,
		newEmail: account.email,
	});
};

const recoveryCodeUsed = async (
	_event: UserEvent,
	{ mail, account, to, time }: Notice,
): Promise<void> => {
	const left = account.recoveryCodesLeft;
	if (left === null || left === undefined) return;
	await mail.recoveryCodeUsed(to, { when: time(), recoveryCodesLeft: left });
};

const newDeviceSignedIn = async (
	event: UserEvent,
	{ mail, options, account, to, time }: Notice,
): Promise<void> => {
	const signedIn = await options.device?.(event, account);
	if (signedIn === null || signedIn === undefined) return;
	await mail.newSignIn(to, {
		device: signedIn.device,
		time: time(),
		...(signedIn.location === undefined ? {} : { location: signedIn.location }),
	});
};

const social = async (
	event: UserEvent,
	{ mail, options, to, time }: Notice,
): Promise<void> => {
	if (!event.provider) return;
	const label = (options.providerLabel ?? defaultProviderLabel)(event.provider);
	const notice = { provider: label, when: time() };
	await (event.type === 'user.socialLinked'
		? mail.socialLinked(to, notice)
		: mail.socialUnlinked(to, notice));
};

const passkey = async (
	event: UserEvent,
	{ mail, to, time }: Notice,
): Promise<void> => {
	if (!event.passkey) return;
	const notice = { passkey: { name: event.passkey.name }, when: time() };
	await (event.type === 'user.passkeyAdded'
		? mail.passkeyAdded(to, notice)
		: mail.passkeyRemoved(to, notice));
};

type Case = (event: never, notice: Notice) => Promise<void>;

/** The events this listener answers, each with its case; every other one is ignored. */
const CASES: Readonly<Record<string, Case>> = {
	'user.passwordChanged': passwordChanged,
	'user.passwordReset': passwordChanged,
	'user.emailChanged': emailChanged,
	'user.secondFactorEnabled': async (_event, { mail, to }) => {
		await mail.twoFactorEnabled(to);
	},
	'user.secondFactorDisabled': async (_event, { mail, to }) => {
		await mail.twoFactorDisabled(to);
	},
	'user.recoveryCodeUsed': recoveryCodeUsed,
	'user.newDeviceSignedIn': newDeviceSignedIn,
	'user.socialLinked': social,
	'user.socialUnlinked': social,
	'user.passkeyAdded': passkey,
	'user.passkeyRemoved': passkey,
};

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
	// janusMail's own fallback is `en`, else its first locale; a configured
	// `fallbackLocale` is not exposed on JanusMail, so a time in an
	// unsupported locale is written in this one (follow-up: nxgt-janus#524).
	const locales: readonly string[] = mail.locales;
	const fallback = locales.includes('en') ? 'en' : (locales[0] ?? 'en');

	return async (event) => {
		if (!Object.hasOwn(CASES, event.type)) return;
		// A first password is a sign-up's own: nothing was changed.
		if (event.type === 'user.passwordChanged' && event.first === true) return;
		const account = await user(event.userId, event);
		if (account === null || account === undefined) return;
		const handle = CASES[event.type] as (
			event: UserEvent,
			notice: Notice,
		) => Promise<void>;
		await handle(event, {
			mail: mail as unknown as JanusMail<string>,
			options: options as unknown as SecurityNoticesOptions<string>,
			account,
			to: { name: account.name, email: account.email, locale: account.locale },
			// Only the cases that print a time call it, so a throwing `when`
			// never stops the others.
			time: () =>
				when(event.occurredAt, pickLocale(account.locale, locales, fallback)),
		});
	};
}
