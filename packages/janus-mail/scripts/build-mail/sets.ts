/**
 * The checks of the two sets `scripts/build-mail.ts` builds: the neutral one
 * and the brandable one, built for a colour chosen at send time.
 */

/** The part of a manifest these checks read. */
export interface BuiltManifest {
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
