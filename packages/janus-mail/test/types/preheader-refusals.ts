/**
 * The refusals of the per-send preheader, numbered after
 * `change-email-refusals.ts`'s and the options' 60: each `@ts-expect-error` is
 * one plausible mistake the compiler refuses, and the README counts them with
 * the others. Below them, the calls that must keep compiling.
 *
 * Typechecked by `tsc --noEmit`, never run.
 */

import type { IssuedToken } from '@softistx/janus';
import { createMemoryMailer } from '@softistx/mail';
import { janusMail, type Recipient } from '../../src/index';

declare const issuedToken: IssuedToken;

const mail = janusMail({
	mailer: createMemoryMailer(),
	from: 'noreply@acme.example',
	brand: 'Acme',
	links: {
		verifyEmail: (token) => `https://acme.example/verify?token=${token}`,
		resetPassword: (token) => `https://acme.example/reset?token=${token}`,
		secureAccount: () => 'https://acme.example/account/security',
		getStarted: () => 'https://acme.example/start',
	},
});
const ada: Recipient = { name: 'Ada', locale: 'fr-CA' };

// ── The refusals ────────────────────────────────────────────────────────────

// 68. preheader given as something else than the text to show.
// @ts-expect-error
await mail.resetPassword(issuedToken, ada, { preheader: 3 });

// 69. preheader given with the recipient rather than as the send's option.
// @ts-expect-error
await mail.verifyEmail(issuedToken, { ...ada, preheader: 'x' });

// ── What must keep compiling ────────────────────────────────────────────────

// The send's own preheader.
await mail.verifyEmail(issuedToken, ada, { preheader: 'Two minutes to go.' });

// A custom template is given the send's preheader.
janusMail({
	mailer: createMemoryMailer(),
	from: 'noreply@acme.example',
	brand: 'Acme',
	links: {
		verifyEmail: (token) => token,
		resetPassword: (token) => token,
		secureAccount: () => 'https://acme.example/account/security',
		getStarted: () => 'https://acme.example/start',
	},
	templates: {
		verifyEmail: ({ preheader, name }) => ({
			subject: 's',
			html: `<p>${preheader ?? ''}${name}</p>`,
			text: preheader ?? name,
		}),
	},
});
