/**
 * The optional sections of the built e-mails, resolved before they are
 * rendered.
 *
 * `@softistx/mail-ui` writes the header's logo and the footer's help link as
 * sections that exist only when a value does: `<!--nx:if logoUrl-->…<!--nx:end
 * logoUrl-->`, and its wordmark `<!--nx:unless logoUrl-->…<!--nx:end
 * logoUrl-->`. `@softistx/mail` does not read them: it fills every variable
 * of the manifest and refuses an empty URL. This module is the consumer's
 * half of that contract (`@softistx/mail-ui`, docs/guide/plugin.md, "The
 * marker contract"): given the names of the values a send leaves out, it
 * answers the built files as they would have been built without them.
 */

/**
 * The values a send may leave out: the brand's logo and its help link, the
 * invitee's name (`invitee`, the invitation's greeting), and the invitation's
 * inviter. An invitation sent without an inviter (a system invitation) reads
 * `systemOrganization` instead: the organization's name under the name of the
 * sentence that has no inviter in it, so each of the two sentences is one
 * optional section and the text part drops the other's line. A send gives
 * exactly one of `inviter` and `systemOrganization`.
 */
export const OPTIONAL_VARIABLES = [
	'logoUrl',
	'supportUrl',
	'invitee',
	'inviter',
	'systemOrganization',
] as const;

/**
 * The subject of the invitation without an inviter, by locale, with the
 * manifest's placeholders: `mail/locales/<locale>.json`'s
 * `invitation.subject-system`, which a spec holds equal. The build cannot
 * make it optional (a subject is one string per locale), so the manifest of a
 * send without an inviter swaps it in.
 */
export const SYSTEM_INVITATION_SUBJECT: Readonly<Record<string, string>> = {
	en: 'You are invited to join {{ organization }}',
	fr: 'Vous êtes invité à rejoindre {{ organization }}',
};

/** The name of a value a send may leave out. */
export type OptionalVariable = (typeof OPTIONAL_VARIABLES)[number];

/** A `{{ name }}` placeholder, whatever the spaces inside the braces. */
const placeholder = (name: string): RegExp =>
	new RegExp(`\\{\\{\\s*${name}\\s*\\}\\}`);

/**
 * The markers of the names this module resolves: `<!--nx:if NAME-->`,
 * `<!--nx:unless NAME-->` and `<!--nx:end NAME-->`. The space after the
 * keyword is read as any white space: the build's HTML formatter wraps a long
 * line inside a comment, so `<!--nx:end` and its name can sit on two lines
 * (mail-ui 1.2.0; fixed in 1.2.1, which keeps them on one line,
 * softistx/nxgt-mail#139). The tolerance also matches the exact form and stays
 * for a lock still on 1.2.0. A marker of another
 * name is left alone, and `resolveFiles` refuses it.
 */
const MARKER = new RegExp(
	`<!--nx:(?:if|unless|end)\\s+(?:${OPTIONAL_VARIABLES.join('|')})\\s*-->`,
	'g',
);

/**
 * The HTML with the sections of `absent` and `present` values resolved: an
 * absent name loses its `nx:if` sections and keeps its `nx:unless` ones, a
 * present name the reverse, then every marker goes. Sections of other names
 * inside one removed go with it; the end marker is matched by name.
 */
export function resolveHtml(
	html: string,
	absent: readonly OptionalVariable[],
): string {
	let resolved = html;
	for (const name of OPTIONAL_VARIABLES) {
		const removed = absent.includes(name) ? 'if' : 'unless';
		resolved = resolved.replace(
			new RegExp(
				`<!--nx:${removed}\\s+${name}\\s*-->.*?<!--nx:end\\s+${name}\\s*-->`,
				'gs',
			),
			'',
		);
	}
	return resolved.replace(MARKER, '');
}

/**
 * The plain text without the lines that hold an absent `{{ name }}`, and
 * without the blank lines they leave behind: a slot is one line that carries
 * its placeholder (the contract), so nothing else of it remains.
 */
export function resolveText(
	text: string,
	absent: readonly OptionalVariable[],
): string {
	if (absent.length === 0) return text;
	const holds = absent.map(placeholder);
	const kept = text
		.split('\n')
		.filter((line) => !holds.some((hold) => hold.test(line)));
	return kept.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** One e-mail of the manifest, as far as this module reads it. */
interface ManifestEmail {
	variables?: readonly string[];
	urlVariables?: readonly string[];
	subject?: Record<string, string>;
	[key: string]: unknown;
}

/** The manifest with the absent names out of every e-mail's `variables` and `urlVariables`. */
export function resolveManifest(
	manifest: string,
	absent: readonly OptionalVariable[],
): string {
	const parsed = JSON.parse(manifest) as {
		emails: Record<string, ManifestEmail>;
	};
	const without = (names: readonly string[] | undefined) =>
		names?.filter((name) => !(absent as readonly string[]).includes(name));
	for (const [name, email] of Object.entries(parsed.emails)) {
		if (name === 'invitation' && email.subject && absent.includes('inviter')) {
			for (const locale of Object.keys(email.subject)) {
				const system = SYSTEM_INVITATION_SUBJECT[locale];
				if (system !== undefined) email.subject[locale] = system;
			}
		}
		if (email.variables) email.variables = without(email.variables) ?? [];
		if (email.urlVariables)
			email.urlVariables = without(email.urlVariables) ?? [];
	}
	return JSON.stringify(parsed, null, 2);
}

/**
 * The built files (`INLINE_MAILS`) as they read when `absent` values are left
 * out of the send: HTML and text resolved, manifest trimmed. Throws an
 * `Error` naming the file when an absent `{{ name }}` or a marker is left over
 * — a section the build wrote outside the contract, a defect of the build
 * rather than a wiring mistake.
 */
export function resolveFiles(
	files: Readonly<Record<string, string>>,
	absent: readonly OptionalVariable[],
): Record<string, string> {
	const left = absent.map(placeholder);
	const resolved: Record<string, string> = {};
	for (const [path, content] of Object.entries(files)) {
		let next = content;
		if (path.endsWith('.html')) next = resolveHtml(content, absent);
		else if (path.endsWith('.txt')) next = resolveText(content, absent);
		else if (path.endsWith('mail-manifest.json')) {
			resolved[path] = resolveManifest(content, absent);
			continue;
		}
		const name = absent.find((_, i) => left[i]?.test(next));
		if (name !== undefined) {
			throw new Error(
				`janusMail.render: ${path} still holds {{ ${name} }} outside an optional section — rebuild the e-mails`,
			);
		}
		if (path.endsWith('.html') && next.includes('<!--nx:')) {
			throw new Error(
				`janusMail.render: ${path} still holds an optional-section marker that is not a logoUrl or supportUrl one — rebuild the e-mails`,
			);
		}
		resolved[path] = next;
	}
	return resolved;
}
