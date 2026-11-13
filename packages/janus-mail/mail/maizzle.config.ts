/**
 * The Maizzle project that builds `@softistx/janus-mail`'s default e-mails. It runs
 * at **our** build, never in a consumer's: `scripts/build-mail.ts` runs
 * `maizzle build` here, and the package ships what it wrote in `../mails/`.
 *
 * Three choices hold the package together:
 *
 * - **The brand is a placeholder.** `ui({ brand: { name: '{{ brand }}' } })`
 *   writes `{{ brand }}` wherever `<NxLayout>` and the presets show the brand's
 *   name, so the manifest lists `brand` among each e-mail's variables and the
 *   renderer fills it at send time, with the name `janusMail({ brand })` was
 *   given. The logo and the help link are placeholders too (`{{ logoUrl }}`,
 *   `{{ supportUrl }}`), optional sections that `src/optional-sections.ts`
 *   resolves before each render. No `url`: it must be absolute and known at
 *   build time.
 * - **A neutral theme.** The primary colour is a near-black grey, and the
 *   tints follow it, so the defaults carry no one's colours. Under dark mode
 *   the button inverts to near-white with near-black text: `#27272a` on the
 *   dark card (`#0f172b`) is 1.2:1 and all but vanishes; `#fafafa` is 17.1:1
 *   against it, and `#18181b` on `#fafafa` 17.0:1. Muted is a pair, since
 *   `@softistx/mail-ui` 0.7.0 flips muted text in dark mode wherever its ground
 *   flips: the sign-in code (`NxCode`) and the muted text, on the muted box,
 *   the dark card or the dark page, follow `color-muted-foreground-dark`,
 *   while a notice's alert keeps its light ground and its light text. The box
 *   turns a step above the dark card, `#1e293b` (@softistx/mail-ui 1.4.0's own dark muted pair, so no override is left), with the code in `#cbd5e1` on
 *   it at 9.85:1; the muted text reads that slate at 12.01:1 on the card and
 *   13.31:1 on the page. A mid-slate box would need dark text there, and the
 *   card and page light text, which no one `color-muted-foreground-dark` gives
 *   all three. The light
 *   muted text is `#5f718a`, a shade under `@softistx/mail-ui`'s `#62748e`, which
 *   read at 4.33:1 on the page and 4.36:1 on the error alert: 4.53:1 and
 *   4.56:1 now, so every muted text is at 4.5:1 or more in both modes.
 *   Info is a pair too, since `@softistx/mail-ui` 1.0.0: it colours the link
 *   under the button (`NxLink`), on the card. Its default `#54a2ff` read
 *   2.63:1 on the white card and 6.78:1 on the dark one, and no single blue
 *   passes both; `#1d4ed8` is 6.70:1 on the white card, and `#93c5fd`, the
 *   dark twin, 9.89:1 on the dark card.
 * - **The locales are the catalogues.** Each `locales/<locale>.json` is a
 *   locale built; the presets are written in `en` and `fr`, and a locale
 *   without their messages fails the build.
 */
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { MaizzleConfig } from '@maizzle/framework';
import { defineMailConfig, productionConfig } from '@softistx/mail-config';
import { i18n } from '@softistx/mail-i18n';
import { presetLeadIns, presetReasons, presets } from '@softistx/mail-presets';
import {
	BRAND_COLOR_AT_SEND,
	ui,
	uiCatalogues,
	uiFooterCatalogues,
} from '@softistx/mail-ui';

/**
 * The presets among the twenty e-mails: `social-linked`, `social-unlinked`,
 * `passkey-added`, `passkey-removed`, `invitation` and `api-key-expiring` are templates of our own
 * in `emails/`. `scripts/build-mail.ts` refuses a build of any other set.
 */
const mails = presets({
	only: [
		'verify-email',
		'reset-password',
		'sign-in-code',
		'magic-link',
		'confirm-action',
		'confirm-new-email',
		'password-changed',
		'email-changed',
		'two-factor-enabled',
		'two-factor-disabled',
		'recovery-code-used',
		'new-sign-in',
		'welcome',
		'sign-up-attempted',
	],
});

/**
 * Two builds of one source (`scripts/build-mail.ts` runs `maizzle build` twice):
 * the neutral set, `../mails`, and, with `JANUS_MAIL_BRANDABLE=1`, the
 * brandable set, `../mails-brandable`, whose button and links are built for a
 * colour chosen at send time (`brand.color: BRAND_COLOR_AT_SEND`, recoloured by
 * `@softistx/mail/brand-color`). The brandable set leaves out the three
 * neutral tokens below that a colour sets (`color-primary`,
 * `color-primary-dark`, `color-primary-foreground-dark`). A future token
 * derived from the colour's slots would leak into the neutral set;
 * `scripts/build-mail.ts` fails the build if `#f10d` is found there.
 */
const brandable = process.env['JANUS_MAIL_BRANDABLE'] === '1';

/** `en` first: it is the fallback locale, the catalogue every other one is checked against. */
const locales = readdirSync(
	fileURLToPath(new URL('./locales/', import.meta.url)),
)
	.filter((file) => file.endsWith('.json'))
	.map((file) => file.slice(0, -'.json'.length))
	.sort((a, b) => (a === 'en' ? -1 : b === 'en' ? 1 : a.localeCompare(b)));

const config: MaizzleConfig = productionConfig(
	defineMailConfig({
		plugins: [
			ui({
				brand: {
					...(brandable ? { color: BRAND_COLOR_AT_SEND } : {}),
					name: '{{ brand }}',
					supportUrl: '{{ supportUrl }}',
					// A header-sized logo, 32 px high (the most mail-ui accepts), not its 120 px default.
					logo: { src: '{{ logoUrl }}', height: 32 },
				},
				theme: {
					...(brandable
						? {}
						: {
								'color-primary': '#27272a',
								'color-primary-dark': '#fafafa',
								'color-primary-foreground-dark': '#18181b',
							}),
					'color-muted-foreground': '#5f718a',
					'color-info': '#1d4ed8',
					'color-info-dark': '#93c5fd',
				},
			}),
			i18n({
				locales,
				fallbackLocale: 'en',
				catalogues: [
					uiCatalogues,
					uiFooterCatalogues,
					mails.catalogues,
					presetReasons,
					presetLeadIns,
				],
				templates: [mails.templates],
				rendererTypes: '../src/generated/mail.ts',
			}),
		],
		output: { path: brandable ? '../mails-brandable' : '../mails' },
	}),
);

export default config;
