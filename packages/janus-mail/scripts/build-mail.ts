/**
 * Builds the default e-mails: `maizzle build` in `mail/`, which writes the
 * HTML and text of each e-mail per locale, and the manifest, to `mails/` —
 * and `src/generated/mail.ts`, the e-mails' variables as a type. It builds two sets from one source: the neutral `mails/` (near-black button,
 * as always) and `mails-brandable/`, built for a colour chosen at send time
 * (`brand.color: BRAND_COLOR_AT_SEND`, recoloured at run time by
 * `@softistx/mail/brand-color`). The build **fails unless the two manifests
 * hold the same e-mails and variables, the neutral set holds no `#f10d..`
 * slot colour, and the brandable set holds it everywhere.**
 *
 * Then, from the manifest:
 *
 * - it **fails unless the manifest's format is the one `@softistx/mail-i18n`
 *   writes, and one `@softistx/mail` 1.5.0 reads** — the peer is `>=1.5.0 <2`, and
 *   a renderer reads every format up to its own, so a newer format would
 *   break an application on the floor;
 * - it **fails unless exactly the nineteen e-mails** of Janus's flows were built,
 *   so a preset added or dropped by a new `@softistx/mail-presets` is a failed
 *   build here, not a surprise in a consumer's outbox;
 * - it writes `src/generated/locales.ts` — the locales built, as a type —
 *   and `src/generated/codes-left.ts` — the plural of the recovery codes
 *   left, in each of them (`./codes-left`) — **only when its content
 *   changed**, so a build that changes nothing leaves the tree clean and
 *   CI's `git diff --exit-code` on `src/generated` holds.
 *
 * Run by the package's `build`, before `../../build.ts`: the TypeScript build
 * reads what this one generated. No consumer ever runs it — the package ships
 * `mails/`, and needs no Maizzle at run time.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MANIFEST_FORMAT } from '@softistx/mail-i18n';
import { buildSets } from './build-mail/build-sets';
import {
	EXPECTED_EMAILS,
	emailsProblem,
	formatProblem,
} from './build-mail/emails';
import {
	inlineMailsModule,
	localesModule,
	readTree,
} from './build-mail/modules';
import {
	type BuiltManifest,
	setsProblem,
	slotLeakProblem,
	slotMissingProblem,
} from './build-mail/sets';
import { writeIfChanged } from './build-mail/write-if-changed';
import { branchesOf, codesLeftMessage, codesLeftModule } from './codes-left';
import { writeSystemSubjects } from './system-subject';

export {
	EXPECTED_EMAILS,
	emailsProblem,
	formatProblem,
	inlineMailsModule,
	localesModule,
};

const MAIL_DIR = fileURLToPath(new URL('../mail/', import.meta.url));
const MANIFEST = fileURLToPath(
	new URL('../mails/mail-manifest.json', import.meta.url),
);
const LOCALES_MODULE = fileURLToPath(
	new URL('../src/generated/locales.ts', import.meta.url),
);
const MAILS_ROOT = fileURLToPath(new URL('../mails/', import.meta.url));
const INLINE_MODULE = fileURLToPath(
	new URL('../src/generated/inline-mails.ts', import.meta.url),
);
const BRANDABLE_ROOT = fileURLToPath(
	new URL('../mails-brandable/', import.meta.url),
);
const BRANDABLE_MANIFEST = fileURLToPath(
	new URL('../mails-brandable/mail-manifest.json', import.meta.url),
);
const BRANDABLE_MODULE = fileURLToPath(
	new URL('../src/generated/inline-mails-brandable.ts', import.meta.url),
);
const CODES_LEFT_MODULE = fileURLToPath(
	new URL('../src/generated/codes-left.ts', import.meta.url),
);

async function main(): Promise<void> {
	await buildSets(MAIL_DIR);

	const manifest: BuiltManifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
	const brandableManifest: BuiltManifest = JSON.parse(
		readFileSync(BRANDABLE_MANIFEST, 'utf8'),
	);
	const neutralFiles = readTree(MAILS_ROOT);
	const brandableFiles = readTree(BRANDABLE_ROOT);
	for (const problem of [
		formatProblem(manifest, MANIFEST_FORMAT),
		emailsProblem(manifest),
		formatProblem(brandableManifest, MANIFEST_FORMAT),
		emailsProblem(brandableManifest),
		setsProblem(manifest, brandableManifest),
		slotLeakProblem(neutralFiles),
		slotMissingProblem(brandableFiles),
	]) {
		if (problem !== null) {
			console.error(problem);
			process.exit(1);
		}
	}

	writeIfChanged(LOCALES_MODULE, localesModule(manifest.locales));
	writeIfChanged(INLINE_MODULE, inlineMailsModule(neutralFiles));
	writeIfChanged(
		BRANDABLE_MODULE,
		inlineMailsModule(brandableFiles, {
			name: 'INLINE_MAILS_BRANDABLE',
			from: 'mails-brandable/',
			doc: 'The built e-mails for a colour chosen at send time (`@softistx/mail/brand-color`), by path under `mails-brandable/`.',
		}),
	);
	writeIfChanged(
		CODES_LEFT_MODULE,
		codesLeftModule(
			Object.fromEntries(
				manifest.locales.map((locale) => [
					locale,
					branchesOf(locale, codesLeftMessage(locale)),
				]),
			),
		),
	);
	writeSystemSubjects(manifest);

	console.log(
		`@softistx/janus-mail: ${EXPECTED_EMAILS.length} e-mails built in ${manifest.locales.join(', ')}`,
	);
}

if (import.meta.main) await main();
