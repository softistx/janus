/**
 * The methods of `JanusMail` that send what a flow issued — a link or a code,
 * to the address the flow answered.
 */
import type { IssuedCode, IssuedToken, StepUpByEmail } from '@softistx/janus';
import type { SentMail } from '@softistx/mail';
import type { JanusMailSendOptions } from './options';
import type { Recipient } from './recipient';

/** The e-mails sent from what a flow issued. */
export interface JanusMailFlows {
	/**
	 * What `auth.verifyEmail.send(user)` answered, to `issued.email`, saying
	 * how long the link stays valid — from `issued.expiresAt`, unless
	 * `options.expiresIn` says it.
	 */
	verifyEmail(
		issued: IssuedToken,
		to: Recipient,
		options?: JanusMailSendOptions,
	): Promise<SentMail>;
	/** What `auth.resetPassword.request(email)` answered, once checked for `null`, to `issued.email`. */
	resetPassword(
		issued: IssuedToken,
		to: Recipient,
		options?: JanusMailSendOptions,
	): Promise<SentMail>;
	/**
	 * The code `auth.signInCode.request(email)` answered, to `issued.email`.
	 * Reads `code`, `email` and `expiresAt` only: the challenge never reaches
	 * the e-mail.
	 */
	signInCode(
		issued: Pick<IssuedCode<unknown>, 'code' | 'email' | 'expiresAt'>,
		to?: Pick<Recipient, 'locale'>,
		options?: JanusMailSendOptions,
	): Promise<SentMail>;
	/**
	 * The sign-in link `auth.magicLink.request(email)` answered, once checked
	 * for `null`, to `issued.email` — its button and its fallback link built
	 * by `links.magicLink(issued.token)`, saying how long it stays valid.
	 * Greets nobody by name, as a sign-in code does not. A `TypeError`, before
	 * anything is rendered, when `janusMail()` was given no `links.magicLink`.
	 */
	magicLink(
		issued: IssuedToken,
		to?: Pick<Recipient, 'locale'>,
		options?: JanusMailSendOptions,
	): Promise<SentMail>;
	/**
	 * What `auth.<type>.changeEmail.send(user, newEmail)` answered, to
	 * `issued.email` — the NEW address, which the account only moves to when
	 * the link is redeemed by `changeEmail.confirm(token)` — greeting
	 * `to.name`, its button and fallback link built by
	 * `links.changeEmail(issued.token)`, saying how long it stays valid. The
	 * former address is told afterwards, by `emailChanged`. A `TypeError`,
	 * before anything is rendered, when `janusMail()` was given no
	 * `links.changeEmail`.
	 */
	changeEmail(
		issued: IssuedToken,
		to: Recipient,
		options?: JanusMailSendOptions,
	): Promise<SentMail>;
	/**
	 * The code `auth.stepUp.request(user)` answered, once narrowed to
	 * `via: 'email'`, to `issued.email`, greeting `to.name`, saying how long
	 * the code lasts, with `links.secureAccount()` for a user who asked for
	 * nothing. Reads `via`, `code`, `email` and `expiresAt` only: the
	 * challenge never reaches the e-mail. A step-up confirmed with the user's
	 * app (`via: 'secondFactor'`) sends nothing: a compile error, and a
	 * `TypeError` in JavaScript.
	 */
	stepUp(
		issued: Pick<
			StepUpByEmail<unknown>,
			'via' | 'code' | 'email' | 'expiresAt'
		>,
		to: Recipient,
		options?: JanusMailSendOptions,
	): Promise<SentMail>;
}
