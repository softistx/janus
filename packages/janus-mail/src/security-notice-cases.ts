/**
 * The cases of `securityNotices`: one function per security event, behind a
 * table keyed by event type. Internal, not exported by the package.
 */
import type { UserEvent } from '@softistx/janus';
import type { WantedLocales } from '@softistx/mail';
import type {
	SecurityNoticeAccount,
	SecurityNoticesOptions,
} from './security-notices';
import type { JanusMail } from './types';

const defaultProviderLabel = (provider: string): string =>
	provider.charAt(0).toUpperCase() + provider.slice(1);

/** What a case reads: the recipient, `mail` and the options; `time` writes the event's time, called only by the cases that use it. */
export interface Notice {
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
export const CASES: Readonly<Record<string, Case>> = {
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
