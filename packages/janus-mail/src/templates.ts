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
import { renderBranded, renderDefault } from './mails';
import type { JanusMailTemplateName, JanusMailTemplates } from './types';

/** An e-mail and the variables a template picks for it: each must be one the e-mail takes. */
type Entry = readonly [keyof MailEmails, readonly string[]];

/** An `Entry` checked against its e-mail: a misspelled variable does not compile. */
function entry<E extends keyof MailEmails>(
	email: E,
	keys: readonly (keyof MailEmails[E])[],
): Entry {
	return [email, keys as readonly string[]];
}

/** The e-mail each template sends, and the variables that e-mail takes besides the brand's links. */
const DEFAULTS: Readonly<Record<JanusMailTemplateName, Entry>> = {
	verifyEmail: entry('verify-email', ['brand', 'name', 'link', 'expiresIn']),
	resetPassword: entry('reset-password', [
		'brand',
		'name',
		'link',
		'expiresIn',
	]),
	signInCode: entry('sign-in-code', ['brand', 'code', 'expiresIn']),
	magicLink: entry('magic-link', ['brand', 'link', 'expiresIn']),
	stepUp: entry('confirm-action', [
		'brand',
		'name',
		'code',
		'expiresIn',
		'link',
	]),
	changeEmail: entry('confirm-new-email', [
		'brand',
		'name',
		'link',
		'expiresIn',
	]),
	welcome: entry('welcome', ['brand', 'name', 'link']),
	passwordChanged: entry('password-changed', ['brand', 'name', 'link']),
	emailChanged: entry('email-changed', ['brand', 'name', 'link', 'newEmail']),
	twoFactorEnabled: entry('two-factor-enabled', ['brand', 'name', 'link']),
	twoFactorDisabled: entry('two-factor-disabled', ['brand', 'name', 'link']),
	recoveryCodeUsed: entry('recovery-code-used', [
		'brand',
		'name',
		'when',
		'recoveryCodesLeft',
		'link',
	]),
	newSignIn: entry('new-sign-in', [
		'brand',
		'name',
		'device',
		'location',
		'time',
		'link',
	]),
	signUpAttempted: entry('sign-up-attempted', [
		'brand',
		'name',
		'device',
		'time',
		'link',
	]),
	socialLinked: entry('social-linked', [
		'brand',
		'name',
		'provider',
		'when',
		'link',
	]),
	socialUnlinked: entry('social-unlinked', [
		'brand',
		'name',
		'provider',
		'when',
		'link',
	]),
	passkeyAdded: entry('passkey-added', [
		'brand',
		'name',
		'passkeyName',
		'when',
		'link',
	]),
	passkeyRemoved: entry('passkey-removed', [
		'brand',
		'name',
		'passkeyName',
		'when',
		'link',
	]),
	invitation: entry('invitation', [
		'brand',
		'inviter',
		'organization',
		'role',
		'link',
		'expiresIn',
		'invitee',
	]),
	apiKeyExpiring: entry('api-key-expiring', [
		'brand',
		'name',
		'keyName',
		'place',
		'expiresOn',
		'link',
	]),
};

/** The brand's optional links, given to every e-mail when set. */
const BRAND_LINKS = ['logoUrl', 'supportUrl'] as const;

/** One default template: the variables its e-mail takes, picked, and the locale apart. */
function defaultTemplate(
	name: JanusMailTemplateName,
	color?: string,
): (variables: Record<string, string>) => Rendered | Promise<Rendered> {
	const [email, keys] = DEFAULTS[name];
	return (variables) => {
		const picked: Record<string, string> = {};
		for (const key of [...keys, ...BRAND_LINKS]) {
			const value = variables[key];
			if (value !== undefined) picked[key] = value;
		}
		// Without an inviter the e-mail has its other sentence, which reads the organization under its own name.
		if (name === 'invitation' && !picked['inviter']) {
			delete picked['inviter'];
			picked['systemOrganization'] = variables['organization'] as string;
		}
		// The invitation's role is a suffix of the sentence, in the recipient's language.
		if (name === 'invitation') {
			picked['role'] = roleSuffix(
				variables['role'] as string,
				variables['locale'] as string,
			);
		}
		// The send's own preheader is a variable of the render: the presets apply it.
		const preheader = variables['preheader'];
		if (preheader !== undefined) picked['preheader'] = preheader;
		const locale = variables['locale'] as string;
		return color === undefined
			? renderDefault(email, picked, locale)
			: renderBranded(color, email, picked, locale);
	};
}

/**
 * The default templates in the brand's colour (`#rrggbb`, lower case), or the
 * neutral ones when `color` is left out. Coloured, each answers a promise: the
 * brandable set is loaded on the first render.
 */
export function defaultTemplates(color?: string): JanusMailTemplates {
	const names = Object.keys(DEFAULTS) as JanusMailTemplateName[];
	// One cast: every template reads its variables as text, whatever its name.
	return Object.freeze(
		Object.fromEntries(
			names.map((name) => [name, defaultTemplate(name, color)]),
		),
	) as unknown as JanusMailTemplates;
}

/**
 * The twenty default templates, in the locales they are built in. The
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
	return defaultTemplates();
}
