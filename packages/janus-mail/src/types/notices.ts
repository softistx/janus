/**
 * The methods of `JanusMail` that tell a user what happened to their account,
 * sent on a `user.*` event or after a change.
 */
import type { SentMail, WantedLocales } from '@softistx/mail';
import type {
	JanusMailApiKeyExpiringOptions,
	JanusMailSendOptions,
} from './options';
import type { Recipient } from './recipient';

/** The notices about an account, and the welcome and the invitation. */
export interface JanusMailNotices {
	/** Tells `to.email` their password was changed, with a link to secure the account. */
	passwordChanged(
		to: Recipient & { readonly email: string },
	): Promise<SentMail>;
	/** Tells the **former** address that the e-mail changed to `newEmail`, with a link to secure the account. */
	emailChanged(
		to: Recipient & { readonly formerEmail: string; readonly newEmail: string },
	): Promise<SentMail>;
	/**
	 * Tells `to.email` two-factor authentication was turned on, with a link to
	 * secure the account — on the `user.secondFactorEnabled` event, or once
	 * `auth.secondFactor.activate` answered.
	 */
	twoFactorEnabled(
		to: Recipient & { readonly email: string },
	): Promise<SentMail>;
	/**
	 * Tells `to.email` two-factor authentication was turned off, with a link
	 * to secure the account — on the `user.secondFactorDisabled` event, which
	 * `auth.secondFactor.disable` sends only when it removed an active factor.
	 */
	twoFactorDisabled(
		to: Recipient & { readonly email: string },
	): Promise<SentMail>;
	/**
	 * Welcomes `to.email` to the brand, with a link to get started — on the
	 * `user.created` event, which `auth.create` and `auth.signUp` send once
	 * the user is inserted.
	 */
	welcome(to: Recipient & { readonly email: string }): Promise<SentMail>;
	/**
	 * Tells `to.email` a recovery code was used on their account, `when`, and
	 * how many are left, with a link to `links.recoveryCodes` — else
	 * `links.secureAccount` — on the `user.recoveryCodeUsed` event. The event
	 * names the user only: read the count with
	 * `auth.secondFactor.recoveryCodesLeft(event.userId)`.
	 *
	 * `when` is text, formatted in the recipient's locale and time zone.
	 * `recoveryCodesLeft` is the count, written as the preset's plural in the
	 * recipient's locale — "You have 1 recovery code left." — or, for a locale
	 * the default e-mails are not built in, the sentence itself.
	 */
	recoveryCodeUsed(
		to: Recipient & { readonly email: string },
		used: {
			readonly when: string;
			readonly recoveryCodesLeft: number | string;
		},
	): Promise<SentMail>;
	/**
	 * Tells `to.email` their account was signed in from a device they had
	 * not signed in from, `time`, on `device` — and `location`, when you know
	 * it — with a link to secure the account: once a sign-in answered
	 * `newDevice: true`, or on the `user.newDeviceSignedIn` event.
	 *
	 * Every value is your text, in the recipient's locale: `device` described
	 * from the request (`'Firefox on macOS'`), `time` formatted in their time
	 * zone. **Janus sees no IP**: `location` is yours to work out, and an
	 * e-mail without one says "Unknown" in its place — "Inconnu" in French.
	 */
	newSignIn(
		to: Recipient & { readonly email: string },
		signIn: {
			readonly device: string;
			readonly time: string;
			readonly location?: string;
		},
	): Promise<SentMail>;
	/**
	 * Tells the owner of an existing account, at `to.email`, that someone
	 * tried to sign up with their address: for a sign-up your application
	 * answers exactly as it answers a new one, so that accounts cannot be
	 * enumerated. Send it instead of the verification mail, to the account
	 * that already exists: `to.name` is that account's, never the name typed
	 * in the form. The e-mail links to `links.getStarted()`, where the owner
	 * signs in or resets the password.
	 *
	 * `device` and `time` are your text, in the recipient's locale, and both
	 * are optional: an e-mail without them says "Unknown" in their place —
	 * "Inconnu" in French. Never put what the requester typed in them.
	 */
	signUpAttempted(
		to: Recipient & { readonly email: string },
		attempt?: {
			readonly device?: string;
			readonly time?: string;
		},
	): Promise<SentMail>;
	/**
	 * Tells `to.email` a `provider` account was linked to their account,
	 * `when`, with a link to secure it via `links.secureAccount` — on the
	 * `user.socialLinked` event. The event carries the provider (the
	 * application's name for it, never the account's id) and names the user by
	 * id: read the user back with `auth.get(event.userId)`.
	 *
	 * `provider` is the name to show ("Google") and `when` is text, formatted
	 * in the recipient's locale and time zone from `event.occurredAt`.
	 */
	socialLinked(
		to: Recipient & { readonly email: string },
		linked: { readonly provider: string; readonly when: string },
	): Promise<SentMail>;
	/**
	 * Tells `to.email` a `provider` account was removed from their account,
	 * `when`, with a link to secure it via `links.secureAccount` — on the
	 * `user.socialUnlinked` event. `provider` and `when` as `socialLinked`'s.
	 */
	socialUnlinked(
		to: Recipient & { readonly email: string },
		unlinked: { readonly provider: string; readonly when: string },
	): Promise<SentMail>;
	/**
	 * Tells `to.email` a passkey was added to their account, `when`, with a
	 * link to secure it via `links.secureAccount` — on the `user.passkeyAdded`
	 * event. Pass the event's `passkey`: only its `name` is shown, never the
	 * credential id. `when` is text, formatted in the recipient's locale and
	 * time zone from `event.occurredAt`.
	 */
	passkeyAdded(
		to: Recipient & { readonly email: string },
		added: {
			readonly passkey: { readonly name: string };
			readonly when: string;
		},
	): Promise<SentMail>;
	/**
	 * Tells `to.email` a passkey was removed from their account, `when`, with
	 * a link to secure it via `links.secureAccount` — on the
	 * `user.passkeyRemoved` event. Arguments as `passkeyAdded`'s. The event
	 * fires once per passkey, so `secondFactor.disable` on an account with
	 * three passkeys sends three events: debounce on `userId` if you want one
	 * e-mail.
	 */
	passkeyRemoved(
		to: Recipient & { readonly email: string },
		removed: {
			readonly passkey: { readonly name: string };
			readonly when: string;
		},
	): Promise<SentMail>;
	/**
	 * Invites `to.email` to join `organization`, from `inviter` — or from no
	 * one when `inviter` is left out (an invitation the system issued, with
	 * `invitedBy: null`): "You are invited to join Globex" — with an
	 * optional `role`, a button and a fallback link to `invitation.link` — the
	 * page of your own that accepts it — saying how long it stays valid, from
	 * `invitation.expiresAt` unless `options.expiresIn` says it. Opens with a
	 * greeting ("Hello Ada,") when `to.name` is given, and without one
	 * otherwise: the invitee may have no account yet. `@softistx/janus` has no
	 * invitation flow, so everything comes from the application; the link is
	 * checked by the renderer (`http:`, `https:` or `mailto:`).
	 */
	invitation(
		to: {
			readonly email: string;
			readonly name?: string;
			readonly locale?: WantedLocales;
		},
		invitation: {
			readonly inviter?: string;
			readonly organization: string;
			readonly role?: string;
			readonly link: string;
			readonly expiresAt: Date;
		},
		options?: JanusMailSendOptions,
	): Promise<SentMail>;
	/**
	 * Tells `to.email` that their API key `key.name`, bound to `place`,
	 * lapses on `key.expiresAt`, with a button and a fallback link to `link` —
	 * your page that lists the keys. Sent by a daily sweep over
	 * `auth.apiKeys.expiring({ within: '7d' })`, once `markExpiryNotified`
	 * claimed the key. Pass the `ApiKey` the sweep answered: only its `name`
	 * and `expiresAt` are read, never its hint. `place` is the display name of
	 * the object the key is bound to (`key.bound`), which only the application
	 * knows. The day is a long date in the recipient's locale, in
	 * `options.timeZone` (default UTC), unless `options.expiresOn` says it; a
	 * `key.expiresAt` already past is a `TypeError`.
	 */
	apiKeyExpiring(
		to: Recipient & { readonly email: string },
		expiring: {
			readonly key: { readonly name: string; readonly expiresAt: Date };
			readonly place: string;
			readonly link: string;
		},
		options?: JanusMailApiKeyExpiringOptions,
	): Promise<SentMail>;
}
