/**
 * `janusMail()`'s options, and the per-send options, in their generic form.
 */
import type { Clock } from '@softistx/janus';
import type { Address, Mailer } from '@softistx/mail';
import type { JanusMailLocale } from '../generated/locales';
import type { JanusMailLinks } from '../link-types';
import type { JanusMailTemplates } from '../template-types';

/**
 * A brand with a colour, a logo and a help link. Each is optional and independent:
 * without `logoUrl` the header shows `name`, without `supportUrl` the footer
 * has no help line.
 */
export interface JanusMailBrand {
	/** The name the e-mails show — in the header, the body and the footer. Text only. */
	readonly name: string;
	/**
	 * The header's logo, instead of the name: an absolute `http(s)` URL, 120px
	 * wide. A mail client loads nothing relative.
	 */
	readonly logoUrl?: string;
	/** The footer's "Need help? Contact us" link: an absolute `http(s)` URL or a `mailto:` address. */
	readonly supportUrl?: string;
	/**
	 * The brand's colour as `#rrggbb`: it colours the action button and the
	 * links, each nudged to AA in light and dark. Left out, the button stays
	 * neutral near-black. Any other form is a `TypeError`.
	 */
	readonly color?: string;
}

/** The options every locale set shares. */
interface JanusMailBaseOptions<L extends string> {
	/** The transport — `@softistx/mail-smtp`, `@softistx/mail-resend`, or `createMemoryMailer()` in tests. */
	readonly mailer: Mailer;
	/** The sender of every e-mail. */
	readonly from: Address;
	/** Where a reply goes, when not to `from`. */
	readonly replyTo?: Address;
	/**
	 * The brand the e-mails show: its name — in the header, the body and the
	 * footer, text only — or `{ name, color?, logoUrl?, supportUrl? }` for a colour,
	 * a logo in the header and a help link in the footer.
	 */
	readonly brand: string | JanusMailBrand;
	readonly links: JanusMailLinks;
	/** The locales to send in. Default the built ones, `['en', 'fr']`. */
	readonly locales?: readonly L[];
	/** The locale when the recipient wants none of `locales`. Default `en`, else the first of `locales`. */
	readonly fallbackLocale?: NoInfer<L>;
	/**
	 * What the time left until a flow's `expiresAt` is measured against: pass
	 * the clock given to `janus({ clock })` — a `fixedClock` in tests. Default
	 * the system clock.
	 */
	readonly clock?: Clock;
}

/**
 * What one send of `verifyEmail`, `resetPassword`, `signInCode`, `magicLink`,
 * `changeEmail`, `stepUp` or `invitation` may pass
 * besides the flow's answer and the recipient.
 */
export interface JanusMailSendOptions {
	/**
	 * How long the link or the code stays valid, as the e-mail shows it —
	 * plain text, already in the recipient's language: `'24 heures'`. Default:
	 * the time left until the flow's `expiresAt`, in the largest whole unit,
	 * in the recipient's locale.
	 */
	readonly expiresIn?: string;
	/**
	 * The preheader of this send: the line a mail client shows after the
	 * subject, in the hidden line of the HTML and the first paragraph of the
	 * text — plain text, already in the recipient's language. Default: the
	 * default e-mail's own, from the catalogue. A custom template is given it
	 * as its `preheader` variable.
	 */
	readonly preheader?: string;
}

/** What one send of `apiKeyExpiring` may pass besides the key and the recipient. */
export interface JanusMailApiKeyExpiringOptions {
	/**
	 * The day the key lapses, as the e-mail shows it — plain text, already in
	 * the recipient's language: `'20 novembre 2026'`. Default: `key.expiresAt`
	 * as a long date (`dateStyle: 'long'`) in the recipient's locale and
	 * `timeZone`.
	 */
	readonly expiresOn?: string;
	/**
	 * The IANA time zone the default `expiresOn` is written in:
	 * `'Europe/Paris'`. Default `'UTC'`. Ignored when `expiresOn` is passed.
	 */
	readonly timeZone?: string;
	/** The preheader of this send, as `JanusMailSendOptions.preheader`. */
	readonly preheader?: string;
}

/**
 * `janusMail()`'s options. `templates` replaces any of the defaults — and
 * **every** one once `locales` holds a locale the defaults are not built in:
 * a default could not render it.
 */
export type JanusMailOptions<L extends string = JanusMailLocale> =
	JanusMailBaseOptions<L> &
		([L] extends [JanusMailLocale]
			? { readonly templates?: Partial<JanusMailTemplates<L>> }
			: { readonly templates: JanusMailTemplates<L> });
