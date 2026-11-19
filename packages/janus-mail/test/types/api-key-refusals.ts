/**
 * The refusals of the API key expiry warning, numbered after
 * `preheader-refusals.ts`'s: each `@ts-expect-error` is one plausible mistake
 * the compiler refuses, and the README counts them with the others. Below
 * them, the sends that must keep compiling — an `ApiKey` as
 * `auth.apiKeys.expiring` lists it among them.
 *
 * Typechecked by `tsc --noEmit`, never run.
 */

import type { CursorPage, UserApiKey } from '@softistx/janus';
import { createMemoryMailer } from '@softistx/mail';
import { janusMail } from '../../src/index';

declare const page: CursorPage<UserApiKey>;
const [key] = page.items;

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
const ada = { name: 'Ada', email: 'ada@example.com' };
const link = 'https://acme.example/account/api-keys';
const ciDeploy = {
	name: 'CI deploy',
	expiresAt: new Date('2026-10-04T11:00:00Z'),
};

// ── The refusals ────────────────────────────────────────────────────────────

// 70. The key without the place it is bound to.
// @ts-expect-error
await mail.apiKeyExpiring(ada, { key: ciDeploy, link });

// 71. `expiresAt` as text: a key that went through JSON, not revived.
await mail.apiKeyExpiring(ada, {
	// @ts-expect-error
	key: { name: 'CI deploy', expiresAt: '2026-10-04T11:00:00Z' },
	place: 'Globex',
	link,
});

// 72. `expiresIn` by habit from the other sends: this one says the day.
await mail.apiKeyExpiring(
	ada,
	{ key: ciDeploy, place: 'Globex', link },
	// @ts-expect-error
	{ expiresIn: '7 days' },
);

// 73. `expiresOn` as the Date rather than the text to show.
await mail.apiKeyExpiring(
	ada,
	{ key: ciDeploy, place: 'Globex', link },
	// @ts-expect-error
	{ expiresOn: new Date() },
);

// 74. A recipient without the address to send to.
await mail.apiKeyExpiring(
	// @ts-expect-error
	{ name: 'Ada' },
	{ key: ciDeploy, place: 'Globex', link },
);

// ── What must keep compiling ────────────────────────────────────────────────

// The ApiKey the sweep listed, as it is: its hint is there, and never read.
if (key) {
	await mail.apiKeyExpiring(ada, { key, place: 'Globex', link });
}
await mail.apiKeyExpiring(
	{ ...ada, locale: 'fr' },
	{ key: ciDeploy, place: 'Globex', link },
	{ timeZone: 'Europe/Paris', preheader: 'Plus que 7 jours.' },
);
await mail.apiKeyExpiring(
	ada,
	{ key: ciDeploy, place: 'Globex', link },
	{ expiresOn: 'Sunday, October 4' },
);
