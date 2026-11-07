/**
 * The default templates: the prebuilt e-mails, filled by `@softistx/mail`'s
 * renderer. Each picks from its variables exactly what its e-mail takes — the
 * renderer refuses a variable too many — so the `locale` beside them goes to
 * the renderer's options, and nowhere else.
 */
import type { Rendered } from '@softistx/mail';
import { roleSuffix } from './invitation-role';
import { renderDefault } from './mails';
import type { JanusMailTemplates } from './types';

/** The two whose variables fill a summary, apart to keep the list short. */
const recoveryCodeUsed: JanusMailTemplates['recoveryCodeUsed'] = ({
	brand,
	name,
	when,
	recoveryCodesLeft,
	link,
	logoUrl,
	supportUrl,
	locale,
}): Rendered =>
	renderDefault(
		'recovery-code-used',
		{ brand, name, when, recoveryCodesLeft, link, logoUrl, supportUrl },
		locale,
	);

const newSignIn: JanusMailTemplates['newSignIn'] = ({
	brand,
	name,
	device,
	location,
	time,
	link,
	logoUrl,
	supportUrl,
	locale,
}): Rendered =>
	renderDefault(
		'new-sign-in',
		{ brand, name, device, location, time, link, logoUrl, supportUrl },
		locale,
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
	verifyEmail: ({
		brand,
		name,
		link,
		expiresIn,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'verify-email',
			{ brand, name, link, expiresIn, logoUrl, supportUrl },
			locale,
		),
	resetPassword: ({
		brand,
		name,
		link,
		expiresIn,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'reset-password',
			{ brand, name, link, expiresIn, logoUrl, supportUrl },
			locale,
		),
	signInCode: ({
		brand,
		code,
		expiresIn,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'sign-in-code',
			{ brand, code, expiresIn, logoUrl, supportUrl },
			locale,
		),
	magicLink: ({
		brand,
		link,
		expiresIn,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'magic-link',
			{ brand, link, expiresIn, logoUrl, supportUrl },
			locale,
		),
	stepUp: ({
		brand,
		name,
		code,
		expiresIn,
		link,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'confirm-action',
			{ brand, name, code, expiresIn, link, logoUrl, supportUrl },
			locale,
		),
	changeEmail: ({
		brand,
		name,
		link,
		expiresIn,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'confirm-new-email',
			{ brand, name, link, expiresIn, logoUrl, supportUrl },
			locale,
		),
	welcome: ({ brand, name, link, logoUrl, supportUrl, locale }): Rendered =>
		renderDefault(
			'welcome',
			{ brand, name, link, logoUrl, supportUrl },
			locale,
		),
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
	passwordChanged: ({
		brand,
		name,
		link,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'password-changed',
			{ brand, name, link, logoUrl, supportUrl },
			locale,
		),
	emailChanged: ({
		brand,
		name,
		link,
		newEmail,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'email-changed',
			{ brand, name, link, newEmail, logoUrl, supportUrl },
			locale,
		),
	twoFactorEnabled: ({
		brand,
		name,
		link,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'two-factor-enabled',
			{ brand, name, link, logoUrl, supportUrl },
			locale,
		),
	twoFactorDisabled: ({
		brand,
		name,
		link,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'two-factor-disabled',
			{ brand, name, link, logoUrl, supportUrl },
			locale,
		),
	recoveryCodeUsed,
	newSignIn,
	signUpAttempted: ({
		brand,
		name,
		device,
		time,
		link,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'sign-up-attempted',
			{ brand, name, device, time, link, logoUrl, supportUrl },
			locale,
		),
});

/** The notices of a social account or a passkey linked or removed. */
const linkedTemplates = (): Pick<
	JanusMailTemplates,
	'socialLinked' | 'socialUnlinked' | 'passkeyAdded' | 'passkeyRemoved'
> => ({
	socialLinked: ({
		brand,
		name,
		provider,
		when,
		link,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'social-linked',
			{ brand, name, provider, when, link, logoUrl, supportUrl },
			locale,
		),
	socialUnlinked: ({
		brand,
		name,
		provider,
		when,
		link,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'social-unlinked',
			{ brand, name, provider, when, link, logoUrl, supportUrl },
			locale,
		),
	passkeyAdded: ({
		brand,
		name,
		passkeyName,
		when,
		link,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'passkey-added',
			{ brand, name, passkeyName, when, link, logoUrl, supportUrl },
			locale,
		),
	passkeyRemoved: ({
		brand,
		name,
		passkeyName,
		when,
		link,
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'passkey-removed',
			{ brand, name, passkeyName, when, link, logoUrl, supportUrl },
			locale,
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
		logoUrl,
		supportUrl,
		locale,
	}): Rendered =>
		renderDefault(
			'invitation',
			{
				brand,
				inviter,
				organization,
				role: roleSuffix(role, locale),
				link,
				expiresIn,
				logoUrl,
				supportUrl,
			},
			locale,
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
