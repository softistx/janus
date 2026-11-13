import { MANIFEST_FORMAT as PEER_MANIFEST_FORMAT } from '@softistx/mail/renderer';
import type { BuiltManifest } from './sets';

/** The e-mails the package promises, sorted as the manifest sorts them. */
export const EXPECTED_EMAILS = [
	'api-key-expiring',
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
			`build-mail: mails/mail-manifest.json is manifest format ${format}, and @softistx/mail 1.5.0, ` +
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
