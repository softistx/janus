/**
 * The refusals of `securityNotices()`, numbered after
 * `change-email-refusals.ts`'s: each `@ts-expect-error` is one plausible
 * mistake the compiler refuses, and the README counts them with the others.
 * Below them, the wirings that must keep compiling.
 *
 * Typechecked by `tsc --noEmit`, never run.
 */

import type { UserEvent } from '@softistx/janus';
import { createMemoryMailer } from '@softistx/mail';
import { janusMail, securityNotices } from '../../src/index';

declare const event: UserEvent;

const mailer = createMemoryMailer();
const mail = janusMail({
	mailer,
	from: 'noreply@acme.example',
	brand: 'Acme',
	links: {
		verifyEmail: (token) => `https://acme.example/verify?token=${token}`,
		resetPassword: (token) => `https://acme.example/reset?token=${token}`,
		secureAccount: () => 'https://acme.example/account/security',
		getStarted: () => 'https://acme.example/start',
	},
});

const ada = { name: 'Ada', email: 'ada@example.com', locale: 'fr' };

// ── The refusals ────────────────────────────────────────────────────────────

// 61. Without the mail that sends the notices.
// @ts-expect-error
securityNotices({ user: () => ada });

// 62. The mailer given where the janusMail() goes: it has no notice methods.
securityNotices({
	// @ts-expect-error
	mail: mailer,
	user: () => ada,
});

// 63. Without `user`: an event names the user by id only, with no address to send to.
// @ts-expect-error
securityNotices({ mail });

// 64. `user` answering an account without the address to tell.
securityNotices({
	mail,
	// @ts-expect-error
	user: () => ({ name: 'Ada' }),
});

// 65. `when` taking the time as text rather than the event's Date.
securityNotices({
	mail,
	user: () => ada,
	// @ts-expect-error
	when: (at: string) => at,
});

// 66. The count as the sentence rather than the number `recoveryCodesLeft()` answers.
securityNotices({
	mail,
	// @ts-expect-error
	user: () => ({ ...ada, recoveryCodesLeft: 'x' }),
});

// 67. `device` answering the device as a bare string rather than `{ device }`.
securityNotices({
	mail,
	user: () => ada,
	// @ts-expect-error
	device: () => 'Firefox',
});

// ── What must keep compiling ────────────────────────────────────────────────

// A synchronous `user`.
const sync = securityNotices({ mail, user: () => ada });
// An asynchronous one, which may find nobody.
const found = securityNotices({
	mail,
	user: async (id, e) =>
		id === e.userId ? { ...ada, recoveryCodesLeft: 3 } : null,
});
// A `user` that answers `undefined` or `null` for a missing user.
securityNotices({ mail, user: () => undefined });
securityNotices({ mail, user: () => null });
// The recovery codes left, `null` for a factor that is gone; a locale list.
securityNotices({
	mail,
	user: () => ({ ...ada, locale: ['fr-CA', 'en'], recoveryCodesLeft: null }),
});
// Every option.
const full = securityNotices({
	mail,
	user: () => ada,
	when: (at, locale) => `${locale} ${at.toISOString()}`,
	device: async () => ({ device: 'Firefox on macOS', location: 'Douala' }),
	providerLabel: (provider) => provider.toUpperCase(),
});

// The listener is what `janus({ events })` takes.
const listeners: ((e: UserEvent) => Promise<void>)[] = [sync, found, full];
for (const listener of listeners) await listener(event);
