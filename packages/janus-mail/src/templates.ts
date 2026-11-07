/**
 * The default templates: the prebuilt e-mails, filled by `@softistx/mail`'s
 * renderer. Each picks from its variables exactly what its e-mail takes — the
 * renderer refuses a variable too many — so the `locale` beside them goes to
 * the renderer's options, and nowhere else.
 */
import type { Rendered } from '@softistx/mail';
import { roleSuffix } from './invitation-role';
import { defaultRenderer } from './mails';
import type { JanusMailTemplates } from './types';

/** The two whose variables fill a summary, apart to keep the list short. */
const recoveryCodeUsed: JanusMailTemplates['recoveryCodeUsed'] = ({
	brand,
	name,
	when,
	recoveryCodesLeft,
	link,
	locale,
}): Rendered =>
	defaultRenderer().render(
		'recovery-code-used',
		{ brand, name, when, recoveryCodesLeft, link },
		{ locale },
	);

const newSignIn: JanusMailTemplates['newSignIn'] = ({
	brand,
	name,
	device,
	location,
	time,
	link,
	locale,
}): Rendered =>
	defaultRenderer().render(
		'new-sign-in',
		{ brand, name, device, location, time, link },
		{ locale },
	);

/** The e-mails that carry a code or a link to act on. */
const accountTemplates = (): Pick<
	JanusMailTemplates,
	| 'verifyEmail'
	| 'resetPassword'
	| 'signInCode'
	| 'magicLink'
	| 'stepUp'
	| 'changeEmail'
	| 'welcome'
> => ({
	verifyEmail: ({ brand, name, link, expiresIn, locale }): Rendered =>
		defaultRenderer().render(
			'verify-email',
			{ brand, name, link, expiresIn },
			{ locale },
		),
	resetPassword: ({ brand, name, link, expiresIn, locale }): Rendered =>
		defaultRenderer().render(
			'reset-password',
			{ brand, name, link, expiresIn },
			{ locale },
		),
	signInCode: ({ brand, code, expiresIn, locale }): Rendered =>
		defaultRenderer().render(
			'sign-in-code',
			{ brand, code, expiresIn },
			{ locale },
		),
	magicLink: ({ brand, link, expiresIn, locale }): Rendered =>
		defaultRenderer().render(
			'magic-link',
			{ brand, link, expiresIn },
			{ locale },
		),
	stepUp: ({ brand, name, code, expiresIn, link, locale }): Rendered =>
		defaultRenderer().render(
			'confirm-action',
			{ brand, name, code, expiresIn, link },
			{ locale },
		),
	changeEmail: ({ brand, name, link, expiresIn, locale }): Rendered =>
		defaultRenderer().render(
			'confirm-new-email',
			{ brand, name, link, expiresIn },
			{ locale },
		),
	welcome: ({ brand, name, link, locale }): Rendered =>
		defaultRenderer().render('welcome', { brand, name, link }, { locale }),
});

/** The notices of a change to the sign-in. */
const securityTemplates = (): Pick<
	JanusMailTemplates,
	| 'passwordChanged'
	| 'emailChanged'
	| 'twoFactorEnabled'
	| 'twoFactorDisabled'
	| 'recoveryCodeUsed'
	| 'newSignIn'
	| 'signUpAttempted'
> => ({
	passwordChanged: ({ brand, name, link, locale }): Rendered =>
		defaultRenderer().render(
			'password-changed',
			{ brand, name, link },
			{ locale },
		),
	emailChanged: ({ brand, name, link, newEmail, locale }): Rendered =>
		defaultRenderer().render(
			'email-changed',
			{ brand, name, link, newEmail },
			{ locale },
		),
	twoFactorEnabled: ({ brand, name, link, locale }): Rendered =>
		defaultRenderer().render(
			'two-factor-enabled',
			{ brand, name, link },
			{ locale },
		),
	twoFactorDisabled: ({ brand, name, link, locale }): Rendered =>
		defaultRenderer().render(
			'two-factor-disabled',
			{ brand, name, link },
			{ locale },
		),
	recoveryCodeUsed,
	newSignIn,
	signUpAttempted: ({ brand, name, device, time, link, locale }): Rendered =>
		defaultRenderer().render(
			'sign-up-attempted',
			{ brand, name, device, time, link },
			{ locale },
		),
});

/** The notices of a social account or a passkey linked or removed. */
const linkedTemplates = (): Pick<
	JanusMailTemplates,
	'socialLinked' | 'socialUnlinked' | 'passkeyAdded' | 'passkeyRemoved'
> => ({
	socialLinked: ({ brand, name, provider, when, link, locale }): Rendered =>
		defaultRenderer().render(
			'social-linked',
			{ brand, name, provider, when, link },
			{ locale },
		),
	socialUnlinked: ({ brand, name, provider, when, link, locale }): Rendered =>
		defaultRenderer().render(
			'social-unlinked',
			{ brand, name, provider, when, link },
			{ locale },
		),
	passkeyAdded: ({ brand, name, passkeyName, when, link, locale }): Rendered =>
		defaultRenderer().render(
			'passkey-added',
			{ brand, name, passkeyName, when, link },
			{ locale },
		),
	passkeyRemoved: ({
		brand,
		name,
		passkeyName,
		when,
		link,
		locale,
	}): Rendered =>
		defaultRenderer().render(
			'passkey-removed',
			{ brand, name, passkeyName, when, link },
			{ locale },
		),
});

/** The organization invitation. */
const invitationTemplates = (): Pick<JanusMailTemplates, 'invitation'> => ({
	invitation: ({
		brand,
		inviter,
		organization,
		role,
		link,
		expiresIn,
		locale,
	}): Rendered =>
		defaultRenderer().render(
			'invitation',
			{
				brand,
				inviter,
				organization,
				role: roleSuffix(role, locale),
				link,
				expiresIn,
			},
			{ locale },
		),
});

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
	return Object.freeze({
		...accountTemplates(),
		...securityTemplates(),
		...linkedTemplates(),
		...invitationTemplates(),
	});
}
