/**
 * Builds the default e-mails: `maizzle build` in `mail/`, which writes the
 * HTML and text of each e-mail per locale, and the manifest, to `mails/` —
 * and `src/generated/mail.ts`, the e-mails' variables as a type.
 *
 * It builds two sets from one source: the neutral `mails/` (near-black button,
 * as always) and `mails-brandable/`, built for a colour chosen at send time
 * (`brand.color: BRAND_COLOR_AT_SEND`, recoloured at run time by
 * `@softistx/mail/brand-color`). The build **fails unless the two manifests
 * hold the same e-mails and variables, the neutral set holds no `#f10d..`
 * slot colour, and the brandable set holds it everywhere.**
 *
 * Then, from the manifest:
 *
 * - it **fails unless the manifest's format is the one `@softistx/mail-i18n`
 *   writes, and one `@softistx/mail` 1.3.0 reads** — the peer is `>=1.3.0 <2`, and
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
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MANIFEST_FORMAT as PEER_MANIFEST_FORMAT } from '@softistx/mail/renderer';
import { MANIFEST_FORMAT } from '@softistx/mail-i18n';
import { $ } from 'bun';
import { branchesOf, codesLeftMessage, codesLeftModule } from './codes-left';

/** The e-mails the package promises, sorted as the manifest sorts them. */
export const EXPECTED_EMAILS = [
	'confirm-action',
	'confirm-new-email',
	'email-changed',
	'invitation',
	'magic-link',
	'new-sign-in',
	'passkey-added',
	'passkey-removed',
	'password-changed',
	'recovery-code-used',
	'reset-password',
	'sign-in-code',
	'sign-up-attempted',
	'social-linked',
	'social-unlinked',
	'two-factor-disabled',
	'two-factor-enabled',
	'verify-email',
	'welcome',
] as const;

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

/** The part of the manifest this script reads. */
interface BuiltManifest {
	readonly formatVersion?: unknown;
	readonly locales: readonly string[];
	readonly emails: Readonly<Record<string, unknown>>;
}

/** The family of reserved colours (`#f10d10` to `#f10d29`) a build for a colour chosen at send time writes. */
const SLOT_FAMILY = '#f10d';

/**
 * Why the brandable set is not the neutral set built for a colour at send
 * time, or `null` when it is: both must list the same e-mails, in the same
 * locales, with the same variables.
 */
export function setsProblem(
	neutral: BuiltManifest,
	brandable: BuiltManifest,
): string | null {
	if (JSON.stringify(neutral) === JSON.stringify(brandable)) return null;
	return (
		'build-mail: the neutral and the brandable sets differ in their manifests — ' +
		'the two builds must hold the same e-mails, locales and variables'
	);
}

/**
 * Why the neutral set is not neutral, or `null` when it is: a file holding a
 * reserved slot colour (`#f10d..`) would send a sentinel to every application
 * that sets no `brand.color`.
 */
export function slotLeakProblem(
	files: Readonly<Record<string, string>>,
): string | null {
	const leaking = Object.keys(files).filter((path) =>
		files[path]?.toLowerCase().includes(SLOT_FAMILY),
	);
	if (leaking.length === 0) return null;
	return (
		`build-mail: the neutral set holds ${SLOT_FAMILY}.. in ${leaking.join(', ')} — ` +
		'a colour slot leaked from the brandable build; the neutral set must stay as it was'
	);
}

/** Why the brandable set is not built for a colour at send time, or `null` when it is: every HTML file holds the slots. */
export function slotMissingProblem(
	files: Readonly<Record<string, string>>,
): string | null {
	const bare = Object.keys(files).filter(
		(path) =>
			path.endsWith('.html') &&
			!files[path]?.toLowerCase().includes(SLOT_FAMILY),
	);
	if (bare.length === 0) return null;
	return `build-mail: the brandable set holds no ${SLOT_FAMILY}.. slot in ${bare.join(', ')} — it was not built with brand.color: BRAND_COLOR_AT_SEND`;
}

/**
 * Why the manifest's format is not one the package can ship, or `null` when
 * it is: it must be the format this `@softistx/mail-i18n` writes (`written`) —
 * anything else is a `mails/` left by another build — and no newer than what
 * the peer's floor reads (`readable`), or an application on that
 * `@softistx/mail` fails at start-up.
 */
export function formatProblem(
	manifest: BuiltManifest,
	written: number,
	readable: number = PEER_MANIFEST_FORMAT,
): string | null {
	const format = manifest.formatVersion;
	if (format !== written) {
		return (
			`build-mail: mails/mail-manifest.json is manifest format ${String(format)}, ` +
			`where @softistx/mail-i18n writes ${written} — a mails/ left by another build; run the build again`
		);
	}
	if (format > readable) {
		return (
			`build-mail: mails/mail-manifest.json is manifest format ${format}, and @softistx/mail 1.4.0, ` +
			`the peer's floor, reads up to ${readable} — raise the @softistx/mail peer's floor to the first version that reads it`
		);
	}
	return null;
}

/** Why a manifest is not the build the package promises, or `null` when it is. */
export function emailsProblem(manifest: BuiltManifest): string | null {
	const built = Object.keys(manifest.emails).sort();
	const same =
		built.length === EXPECTED_EMAILS.length &&
		built.every((email, i) => email === EXPECTED_EMAILS[i]);
	if (same) return null;
	return (
		`build-mail: the build holds ${built.join(', ') || 'no e-mail'}, ` +
		`where the package promises exactly ${EXPECTED_EMAILS.join(', ')}`
	);
}

/** The source of `src/generated/locales.ts` for the locales built, in the manifest's order. */
export function localesModule(locales: readonly string[]): string {
	const list = locales.map((locale) => `'${locale}'`).join(', ');
	return [
		'// Generated by scripts/build-mail.ts from mails/mail-manifest.json, after',
		'// each build of the default e-mails. Never edited; committed.',
		'',
		'/** The locales the default e-mails are built in, the fallback locale first. */',
		`export const LOCALES = [${list}] as const;`,
		'',
		'/** A locale the default e-mails are built in. */',
		'export type JanusMailLocale = (typeof LOCALES)[number];',
		'',
	].join('\n');
}

/**
 * The source of `src/generated/inline-mails.ts`: every file of `mails/`, by
 * its path under it, as a string in the JavaScript, so a bundler carries the
 * e-mails along with the code. Not committed (like `mails/`): a build
 * artifact.
 */
export function inlineMailsModule(
	files: Readonly<Record<string, string>>,
	set: { name: string; from: string; doc: string } = {
		name: 'INLINE_MAILS',
		from: 'mails/',
		doc: 'The built e-mails, by path under `mails/`.',
	},
): string {
	const entries = Object.keys(files)
		.sort()
		.map(
			(path) => `\t${JSON.stringify(path)}: ${JSON.stringify(files[path])},`,
		);
	return [
		`// Generated by scripts/build-mail.ts from ${set.from}, after each build of the`,
		'// default e-mails. Never edited, never committed.',
		'',
		`/** ${set.doc} */`,
		`export const ${set.name}: Readonly<Record<string, string>> = {`,
		...entries,
		'};',
		'',
	].join('\n');
}

/** Every file under `dir`, by its `/`-separated path under it. */
function readTree(dir: string, prefix = ''): Record<string, string> {
	const files: Record<string, string> = {};
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = `${prefix}${entry.name}`;
		if (entry.isDirectory())
			Object.assign(files, readTree(`${dir}${entry.name}/`, `${path}/`));
		else files[path] = readFileSync(`${dir}${entry.name}`, 'utf8');
	}
	return files;
}

/** Writes `source` to `path` unless it already holds it: an unchanged build leaves the tree clean. */
async function writeIfChanged(path: string, source: string): Promise<void> {
	const current = await Bun.file(path)
		.text()
		.catch(() => null);
	if (current !== source) writeFileSync(path, source);
}

async function main(): Promise<void> {
	for (const brandable of ['0', '1']) {
		const build = await $`maizzle build`
			.cwd(MAIL_DIR)
			.env({ ...process.env, ['JANUS_MAIL_BRANDABLE']: brandable })
			.nothrow();
		if (build.exitCode !== 0) {
			console.error('build-mail: maizzle build failed — see its output above');
			process.exit(1);
		}
	}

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

	await writeIfChanged(LOCALES_MODULE, localesModule(manifest.locales));
	await writeIfChanged(INLINE_MODULE, inlineMailsModule(neutralFiles));
	await writeIfChanged(
		BRANDABLE_MODULE,
		inlineMailsModule(brandableFiles, {
			name: 'INLINE_MAILS_BRANDABLE',
			from: 'mails-brandable/',
			doc: 'The built e-mails for a colour chosen at send time (`@softistx/mail/brand-color`), by path under `mails-brandable/`.',
		}),
	);
	await writeIfChanged(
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

	console.log(
		`@softistx/janus-mail: ${EXPECTED_EMAILS.length} e-mails built in ${manifest.locales.join(', ')}`,
	);
}

if (import.meta.main) await main();
