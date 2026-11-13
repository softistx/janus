/**
 * The public types of `@softistx/janus-mail`, in their generic form. The
 * implementation works on a degenericised mirror (`string` locales) and casts
 * once, in `janusMail()`. Split by role: the options, the recipient, the
 * e-mails sent from a flow's answer and the notices.
 */
import type { JanusMailLocale } from '../generated/locales';
import type { JanusMailTemplates } from '../template-types';
import type { JanusMailFlows } from './flows';
import type { JanusMailNotices } from './notices';

export type { JanusMailLocale } from '../generated/locales';
export type { JanusMailLinks } from '../link-types';
export type {
	JanusMailBrandAssets,
	JanusMailTemplate,
	JanusMailTemplateName,
	JanusMailTemplates,
	JanusMailVariables,
} from '../template-types';
export type { JanusMailFlows } from './flows';
export type { JanusMailNotices } from './notices';
export type {
	JanusMailApiKeyExpiringOptions,
	JanusMailBrand,
	JanusMailOptions,
	JanusMailSendOptions,
} from './options';
export type { Recipient } from './recipient';

/**
 * The e-mails of Janus's flows, each sent to the address the flow answered.
 * Each method resolves once the mailer took the e-mail, with its answer, and
 * rejects with the mailer's `MailFailure` or `MailRefused`, untouched.
 */
export interface JanusMail<L extends string = JanusMailLocale>
	extends JanusMailFlows,
		JanusMailNotices {
	/** The templates in use: the defaults, with `templates` over them. */
	readonly templates: JanusMailTemplates<L>;
	/** The locales sent in. */
	readonly locales: readonly L[];
	/** The locale sent when the recipient wants none of `locales`: the configured `fallbackLocale`, else `en`, else the first of `locales`. */
	readonly fallbackLocale: L;
}
