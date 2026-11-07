/**
 * The default templates: the prebuilt e-mails, filled by `@softistx/mail`'s
 * renderer. Each picks from its variables exactly what its e-mail takes — the
 * renderer refuses a variable too many — so the `locale` beside them goes to
 * the renderer's options, and nowhere else. The brand's `logoUrl` and
 * `supportUrl` go with every e-mail, only when set.
 */
import type { Rendered } from '@softistx/mail';
import type { MailEmails } from './generated/mail';
import { roleSuffix } from './invitation-role';
import { renderDefault } from './mails';
import type { JanusMailTemplateName, JanusMailTemplates } from './types';

/** The e-mail each template sends, and the variables that e-mail takes besides the brand's links. */
const DEFAULTS: Readonly<
	Record<JanusMailTemplateName, readonly [keyof MailEmails, readonly string[]]>
> = {
	verifyEmail: ['verify-email', ['brand', 'name', 'link', 'expiresIn']],
	resetPassword: ['reset-password', ['brand', 'name', 'link', 'expiresIn']],
	signInCode: ['sign-in-code', ['brand', 'code', 'expiresIn']],
	magicLink: ['magic-link', ['brand', 'link', 'expiresIn']],
	stepUp: ['confirm-action', ['brand', 'name', 'code', 'expiresIn', 'link']],
	changeEmail: ['confirm-new-email', ['brand', 'name', 'link', 'expiresIn']],
	welcome: ['welcome', ['brand', 'name', 'link']],
	passwordChanged: ['password-changed', ['brand', 'name', 'link']],
	emailChanged: ['email-changed', ['brand', 'name', 'link', 'newEmail']],
	twoFactorEnabled: ['two-factor-enabled', ['brand', 'name', 'link']],
	twoFactorDisabled: ['two-factor-disabled', ['brand', 'name', 'link']],
	recoveryCodeUsed: [
		'recovery-code-used',
		['brand', 'name', 'when', 'recoveryCodesLeft', 'link'],
	],
	newSignIn: [
		'new-sign-in',
		['brand', 'name', 'device', 'location', 'time', 'link'],
	],
	signUpAttempted: [
		'sign-up-attempted',
		['brand', 'name', 'device', 'time', 'link'],
	],
	socialLinked: [
		'social-linked',
		['brand', 'name', 'provider', 'when', 'link'],
	],
	socialUnlinked: [
		'social-unlinked',
		['brand', 'name', 'provider', 'when', 'link'],
	],
	passkeyAdded: [
		'passkey-added',
		['brand', 'name', 'passkeyName', 'when', 'link'],
	],
	passkeyRemoved: [
		'passkey-removed',
		['brand', 'name', 'passkeyName', 'when', 'link'],
	],
	invitation: [
		'invitation',
		['brand', 'inviter', 'organization', 'role', 'link', 'expiresIn'],
	],
};

/** The brand's optional links, given to every e-mail when set. */
const BRAND_LINKS = ['logoUrl', 'supportUrl'] as const;

/** One default template: the variables its e-mail takes, picked, and the locale apart. */
function defaultTemplate(
	name: JanusMailTemplateName,
): (variables: Record<string, string>) => Rendered {
	const [email, keys] = DEFAULTS[name];
	return (variables) => {
		const picked: Record<string, string> = {};
		for (const key of [...keys, ...BRAND_LINKS]) {
			const value = variables[key];
			if (value !== undefined) picked[key] = value;
		}
		// The invitation's role is a suffix of the sentence, in the recipient's language.
		if (name === 'invitation') {
			picked['role'] = roleSuffix(
				variables['role'] as string,
				variables['locale'] as string,
			);
		}
		return renderDefault(
			email,
			picked as unknown as Parameters<typeof renderDefault>[1],
			variables['locale'] as string,
		);
	};
}

/**
 * The nineteen default templates, in the locales they are built in. The
 * renderer behind them is created on the first render, not here.
 *
 * ```ts
 * const defaults = janusTemplates();
 * const { subject } = await defaults.verifyEmail({ brand: 'Acme', name: 'Ada', link, locale: 'fr' });
 * ```
 *
 * A URL that is not `http:`, `https:` or `mailto:` throws `MailRefused`; a
 * missing `mails/` folder throws when the first one renders.
 */
export function janusTemplates(): JanusMailTemplates {
	const names = Object.keys(DEFAULTS) as JanusMailTemplateName[];
	// One cast: every template reads its variables as text, whatever its name.
	return Object.freeze(
		Object.fromEntries(names.map((name) => [name, defaultTemplate(name)])),
	) as unknown as JanusMailTemplates;
}
