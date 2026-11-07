/**
 * The default e-mails, and the one renderer that reads them.
 *
 * The built e-mails are inlined in the JavaScript (`./generated/inline-mails`,
 * written by `scripts/build-mail.ts`), so the package finds them wherever its
 * code ends up — in particular inside an application's own bundle, where no
 * `mails/` folder sits beside `import.meta.url`. The renderer takes them from
 * memory (`createMailRenderer({ files })`): nothing is written anywhere.
 */
import type { Rendered } from '@softistx/mail';
import { createMailRenderer, type MailRenderer } from '@softistx/mail/renderer';
import { INLINE_MAILS } from './generated/inline-mails';
import type { MailEmails } from './generated/mail';
import {
	OPTIONAL_VARIABLES,
	type OptionalVariable,
	resolveFiles,
} from './optional-sections';

/** The renderers created, by the values they leave out: at most four, one per combination. */
const renderers = new Map<string, MailRenderer<MailEmails>>();

/**
 * The renderer of the default e-mails for a send that leaves `absent` out,
 * created on first use and shared by every `janusMail()` and
 * `janusTemplates()` after it.
 *
 * Lazy, so importing the package reads nothing: an application that
 * overrides every template never builds it.
 */
export function defaultRenderer(
	absent: readonly OptionalVariable[] = [],
): MailRenderer<MailEmails> {
	const key = absent.join(',');
	let renderer = renderers.get(key);
	if (renderer === undefined) {
		renderer = createMailRenderer<MailEmails>({
			files: resolveFiles(INLINE_MAILS, absent),
		});
		renderers.set(key, renderer);
	}
	return renderer;
}

/** What a send gives an e-mail: the build's variables, the logo and the help link optional. */
export type RenderVariables<K extends keyof MailEmails> = Omit<
	MailEmails[K],
	OptionalVariable
> & { readonly [V in OptionalVariable]?: string | undefined };

/**
 * Renders a default e-mail. A `logoUrl` or `supportUrl` that is not given (or
 * is empty) is left out: its sections go from the e-mail and the renderer is
 * the one built without it.
 */
export function renderDefault<K extends keyof MailEmails>(
	name: K,
	variables: RenderVariables<K> | Readonly<Record<string, string>>,
	locale: string,
): Rendered {
	const given: Record<string, unknown> = { ...variables };
	const absent = OPTIONAL_VARIABLES.filter((variable) => {
		const value = given[variable];
		const missing = value === undefined || value === '';
		if (missing) delete given[variable];
		return missing;
	});
	return defaultRenderer(absent).render(
		name,
		given as unknown as MailEmails[K],
		{ locale },
	);
}
