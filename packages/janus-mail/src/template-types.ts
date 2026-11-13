/**
 * The public types of the templates, in their generic form: what each e-mail
 * is given, and the function that renders it. Re-exported by `./types`.
 */
import type { Rendered } from '@softistx/mail';
import type { JanusMailLocale } from './generated/locales';

/**
 * The brand's two optional links, given to every template when
 * `janusMail({ brand: { name, logoUrl, supportUrl } })` was given them, and
 * left out of the variables otherwise.
 */
export interface JanusMailBrandAssets {
	/** The header's logo: an absolute `http(s)` URL. Without it, the header shows the brand's name. */
	readonly logoUrl?: string;
	/** The footer's help link: an absolute `http(s)` URL or a `mailto:` address. Without it, no help line. */
	readonly supportUrl?: string;
}

/**
 * What each e-mail's template is given, by template name, before the brand's
 * links. Every value is
 * text: `brand` is the name `janusMail({ brand })` was given, `name` the
 * recipient's, `link` an absolute URL from `links`, and `expiresIn` how long
 * the link or the code stays valid, in the recipient's locale — "1 hour",
 * "1 heure" — or the send's own `expiresIn`.
 *
 * Held equal to the build's variables by `test/types/variables.ts`: an e-mail
 * of the build that gains or loses a variable fails the typecheck there.
 */
interface TemplateVariables {
	readonly verifyEmail: {
		readonly brand: string;
		readonly name: string;
		readonly link: string;
		readonly expiresIn: string;
	};
	readonly resetPassword: {
		readonly brand: string;
		readonly name: string;
		readonly link: string;
		readonly expiresIn: string;
	};
	/** No `challenge`, ever: it is the visitor's secret, and never goes in an e-mail. */
	readonly signInCode: {
		readonly brand: string;
		readonly code: string;
		readonly expiresIn: string;
	};
	/** No `name`: the e-mail greets nobody, as the sign-in code's does not. */
	readonly magicLink: {
		readonly brand: string;
		readonly link: string;
		readonly expiresIn: string;
	};
	/**
	 * `link` is where the account is secured, for a user who asked for no
	 * step-up. No `challenge`, ever, as for the sign-in code.
	 */
	readonly stepUp: {
		readonly brand: string;
		readonly name: string;
		readonly code: string;
		readonly expiresIn: string;
		readonly link: string;
	};
	/**
	 * `name` is the user's, `link` the page that confirms the new address —
	 * `links.changeEmail(token)` — and the e-mail goes to the new address.
	 */
	readonly changeEmail: {
		readonly brand: string;
		readonly name: string;
		readonly link: string;
		readonly expiresIn: string;
	};
	readonly passwordChanged: {
		readonly brand: string;
		readonly name: string;
		readonly link: string;
	};
	readonly emailChanged: {
		readonly brand: string;
		readonly name: string;
		readonly link: string;
		readonly newEmail: string;
	};
	readonly twoFactorEnabled: {
		readonly brand: string;
		readonly name: string;
		readonly link: string;
	};
	readonly twoFactorDisabled: {
		readonly brand: string;
		readonly name: string;
		readonly link: string;
	};
	/**
	 * `when` is the sender's text, already in the recipient's locale and time
	 * zone; `recoveryCodesLeft` the sentence of the codes left — "You have 9
	 * recovery codes left." — formatted by `recoveryCodeUsed` from the count,
	 * or the send's own text.
	 */
	readonly recoveryCodeUsed: {
		readonly brand: string;
		readonly name: string;
		readonly when: string;
		readonly recoveryCodesLeft: string;
		readonly link: string;
	};
	/**
	 * `device`, `time` and `location` are the sender's text, already in the
	 * recipient's locale. Without a `location` from the sender, it is
	 * "Unknown" in the send's locale — "Inconnu" in `fr` — the
	 * language's text for a regional `en` or `fr` tag, `en`'s for any other.
	 * `link` is where the account is secured.
	 */
	readonly newSignIn: {
		readonly brand: string;
		readonly name: string;
		readonly device: string;
		readonly location: string;
		readonly time: string;
		readonly link: string;
	};
	/** `name` is in the subject too: "Welcome, Ada". */
	readonly welcome: {
		readonly brand: string;
		readonly name: string;
		readonly link: string;
	};
	/**
	 * `device` and `time` are the sender's text, in the recipient's locale;
	 * where the sender knew neither, "Unknown" in the send's locale. `name` is
	 * the existing account's, never the one typed by whoever tried. `link` is
	 * where the owner signs in or resets the password.
	 */
	readonly signUpAttempted: {
		readonly brand: string;
		readonly name: string;
		readonly device: string;
		readonly time: string;
		readonly link: string;
	};
	/**
	 * `provider` is the name to show ("Google") and `when` the sender's text,
	 * in the recipient's locale and time zone; `link` is where the account is
	 * secured.
	 */
	readonly socialLinked: {
		readonly brand: string;
		readonly name: string;
		readonly provider: string;
		readonly when: string;
		readonly link: string;
	};
	/** The same variables as `socialLinked`. */
	readonly socialUnlinked: {
		readonly brand: string;
		readonly name: string;
		readonly provider: string;
		readonly when: string;
		readonly link: string;
	};
	/**
	 * `passkeyName` is the name the user gave the passkey, never its
	 * credential id; `when` the sender's text, in the recipient's locale and
	 * time zone; `link` is where the account is secured.
	 */
	readonly passkeyAdded: {
		readonly brand: string;
		readonly name: string;
		readonly passkeyName: string;
		readonly when: string;
		readonly link: string;
	};
	/** The same variables as `passkeyAdded`. */
	readonly passkeyRemoved: {
		readonly brand: string;
		readonly name: string;
		readonly passkeyName: string;
		readonly when: string;
		readonly link: string;
	};
	/**
	 * `inviter` and `organization` are the names to show (`inviter` is left
	 * out of an invitation the system sent, which names no one); `role` the role as
	 * the sender wrote it ("Editor"), or `''` when the invitation has none.
	 * `link` is the page that accepts the invitation, built by the
	 * application, and `expiresIn` how long it stays valid. `invitee` is the
	 * recipient's name when the send had one (`to.name`), left out otherwise:
	 * the default e-mail greets them by it.
	 */
	readonly invitation: {
		readonly brand: string;
		readonly inviter?: string;
		readonly organization: string;
		readonly role: string;
		readonly link: string;
		readonly expiresIn: string;
		readonly invitee?: string;
	};
	/** See `JanusMailNotices.apiKeyExpiring`: `keyName` is the key's name, never its hint. */
	readonly apiKeyExpiring: {
		readonly brand: string;
		readonly name: string;
		readonly keyName: string;
		readonly place: string;
		readonly expiresOn: string;
		readonly link: string;
	};
}

/**
 * What each e-mail's template is given, by template name: the e-mail's own
 * variables and the brand's optional `logoUrl` and `supportUrl`.
 */
export type JanusMailVariables = {
	readonly [K in keyof TemplateVariables]: TemplateVariables[K] &
		JanusMailBrandAssets;
};

/** The name of one of the twenty templates: `verifyEmail`, `resetPassword`, … */
export type JanusMailTemplateName = keyof JanusMailVariables;

/**
 * One e-mail: its variables and the locale picked for the recipient, in; its
 * `subject`, `html` and `text`, out — escaping is then the function's job. A
 * default, from the prebuilt e-mails, or yours: React Email, a string, or
 * another Maizzle build.
 */
export type JanusMailTemplate<V, L extends string = JanusMailLocale> = (
	variables: V & {
		readonly locale: L;
		/** The send's own `{ preheader }`, on the methods that take one, when it passed one. */
		readonly preheader?: string;
	},
) => Rendered | PromiseLike<Rendered>;

/** The twenty templates, each for the locales `L`. */
export type JanusMailTemplates<L extends string = JanusMailLocale> = {
	readonly [K in JanusMailTemplateName]: JanusMailTemplate<
		JanusMailVariables[K],
		L
	>;
};
