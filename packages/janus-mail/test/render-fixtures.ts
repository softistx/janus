import type { SentMail } from '@softistx/mail';
import type { JanusMail, JanusMailTemplateName } from '../src/types';
import {
	emailChange,
	reset,
	signIn,
	signInLink,
	stepUp,
	verification,
} from './setup';

export const name = 'Ada <3';

/** Sends one e-mail of each template, to a recipient who wants `locale`. */
export const sends: Record<
	JanusMailTemplateName,
	(mail: JanusMail, locale: string) => Promise<SentMail>
> = {
	verifyEmail: (mail, locale) =>
		mail.verifyEmail(verification, { name, locale }),
	resetPassword: (mail, locale) => mail.resetPassword(reset, { name, locale }),
	signInCode: (mail, locale) => mail.signInCode(signIn, { locale }),
	magicLink: (mail, locale) => mail.magicLink(signInLink, { locale }),
	stepUp: (mail, locale) => mail.stepUp(stepUp, { name, locale }),
	changeEmail: (mail, locale) =>
		mail.changeEmail(emailChange, { name, locale }),
	passwordChanged: (mail, locale) =>
		mail.passwordChanged({ name, locale, email: 'ada@example.com' }),
	emailChanged: (mail, locale) =>
		mail.emailChanged({
			name,
			locale,
			formerEmail: 'ada@example.com',
			newEmail: 'ada@new.example',
		}),
	twoFactorEnabled: (mail, locale) =>
		mail.twoFactorEnabled({ name, locale, email: 'ada@example.com' }),
	twoFactorDisabled: (mail, locale) =>
		mail.twoFactorDisabled({ name, locale, email: 'ada@example.com' }),
	recoveryCodeUsed: (mail, locale) =>
		mail.recoveryCodeUsed(
			{ name, locale, email: 'ada@example.com' },
			{ when: '28/09/2026 14:05', recoveryCodesLeft: 9 },
		),
	newSignIn: (mail, locale) =>
		mail.newSignIn(
			{ name, locale, email: 'ada@example.com' },
			{ device: 'Firefox on macOS', time: '29/09/2026 09:12' },
		),
	welcome: (mail, locale) =>
		mail.welcome({ name, locale, email: 'ada@example.com' }),
	signUpAttempted: (mail, locale) =>
		mail.signUpAttempted(
			{ name, locale, email: 'ada@example.com' },
			{ device: 'Firefox on macOS', time: '29/09/2026 09:12' },
		),
	socialLinked: (mail, locale) =>
		mail.socialLinked(
			{ name, locale, email: 'ada@example.com' },
			{ provider: 'Google', when: '29/09/2026 09:12' },
		),
	socialUnlinked: (mail, locale) =>
		mail.socialUnlinked(
			{ name, locale, email: 'ada@example.com' },
			{ provider: 'Google', when: '29/09/2026 09:12' },
		),
	passkeyAdded: (mail, locale) =>
		mail.passkeyAdded(
			{ name, locale, email: 'ada@example.com' },
			{ passkey: { name: 'Touch ID' }, when: '29/09/2026 09:12' },
		),
	passkeyRemoved: (mail, locale) =>
		mail.passkeyRemoved(
			{ name, locale, email: 'ada@example.com' },
			{ passkey: { name: 'Touch ID' }, when: '29/09/2026 09:12' },
		),
	invitation: (mail, locale) =>
		mail.invitation(
			{ locale, email: 'ada@example.com' },
			{
				inviter: 'Grace',
				organization: 'Globex',
				link: 'https://acme.example/invitations/accept?token=tok-inv-1',
				expiresAt: new Date('2026-09-28T11:00:00Z'),
			},
		),
	apiKeyExpiring: (mail, locale) =>
		mail.apiKeyExpiring(
			{ name, locale, email: 'ada@example.com' },
			{
				key: { name: 'CI deploy', expiresAt: new Date('2026-10-04T11:00:00Z') },
				place: 'Globex',
				link: 'https://acme.example/account?tab=api-keys',
			},
		),
};

export const subjects: Record<
	JanusMailTemplateName,
	{ en: string; fr: string }
> = {
	verifyEmail: {
		en: 'Confirm your e-mail address',
		fr: 'Confirmez votre adresse e-mail',
	},
	resetPassword: {
		en: 'Reset your password',
		fr: 'Réinitialisez votre mot de passe',
	},
	// A no-break space before the colon, as French typography writes it.
	signInCode: {
		en: 'Your sign-in code: 042817',
		fr: 'Votre code de connexion\u00a0: 042817',
	},
	magicLink: {
		en: 'Your sign-in link',
		fr: 'Votre lien de connexion',
	},
	stepUp: {
		en: 'Your confirmation code',
		fr: 'Votre code de confirmation',
	},
	changeEmail: {
		en: 'Confirm your new e-mail address',
		fr: 'Confirmez votre nouvelle adresse e-mail',
	},
	passwordChanged: {
		en: 'Your password was changed',
		fr: 'Votre mot de passe a été modifié',
	},
	emailChanged: {
		en: 'Your e-mail address was changed',
		fr: 'Votre adresse e-mail a été modifiée',
	},
	twoFactorEnabled: {
		en: 'Two-factor authentication was turned on',
		fr: "L'authentification à deux facteurs a été activée",
	},
	twoFactorDisabled: {
		en: 'Two-factor authentication was turned off',
		fr: "L'authentification à deux facteurs a été désactivée",
	},
	recoveryCodeUsed: {
		en: 'A recovery code was used on your account',
		fr: 'Un code de récupération a été utilisé sur votre compte',
	},
	newSignIn: {
		en: 'New sign-in to your account',
		fr: 'Nouvelle connexion à votre compte',
	},
	// The one subject with a placeholder: the name, written as is.
	welcome: {
		en: 'Welcome, Ada <3',
		fr: 'Bienvenue, Ada <3',
	},
	signUpAttempted: {
		en: 'Someone tried to sign up with your e-mail address',
		fr: "Quelqu'un a tenté de s'inscrire avec votre adresse e-mail",
	},
	socialLinked: {
		en: 'A Google account was linked to your account',
		fr: 'Un compte Google a été lié à votre compte',
	},
	socialUnlinked: {
		en: 'A Google account was unlinked from your account',
		fr: 'Un compte Google a été dissocié de votre compte',
	},
	passkeyAdded: {
		en: 'A passkey was added to your account',
		fr: 'Une clé d’accès a été ajoutée à votre compte',
	},
	passkeyRemoved: {
		en: 'A passkey was removed from your account',
		fr: 'Une clé d’accès a été supprimée de votre compte',
	},
	invitation: {
		en: 'Grace invited you to join Globex',
		fr: 'Grace vous invite à rejoindre Globex',
	},
	apiKeyExpiring: {
		en: 'Your API key CI deploy expires on October 4, 2026',
		fr: 'Votre clé d’API CI deploy expire le 4 octobre 2026',
	},
};
