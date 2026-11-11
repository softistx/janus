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
import { recolor } from '@softistx/mail/brand-color';
import { createMailRenderer, type MailRenderer } from '@softistx/mail/renderer';
import { INLINE_MAILS } from './generated/inline-mails';
import type { MailEmails } from './generated/mail';
import {
	OPTIONAL_VARIABLES,
	type OptionalVariable,
	resolveFiles,
} from './optional-sections';

/** The neutral renderers, by the values they leave out: one per combination of the five optional variables (at most thirty-two). */
const renderers = new Map<string, MailRenderer<MailEmails>>();

/** The colours kept at once: a colour is an application's choice, so a handful at most; the least recently used goes first. */
export const MAX_COLOURS = 16;

/** One colour: its recoloured files, made once, and its renderers by the values they leave out. */
interface Coloured {
	readonly files: Readonly<Record<string, string>>;
	readonly renderers: Map<string, MailRenderer<MailEmails>>;
}

const colours = new Map<string, Coloured>();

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

/** The neutral set stays in the bundle; the brandable one is a chunk, loaded by the first coloured send. */
async function brandableMails(): Promise<Readonly<Record<string, string>>> {
	return (await import('./generated/inline-mails-brandable'))
		.INLINE_MAILS_BRANDABLE;
}

/** The files of the brandable set recoloured: each HTML before anything else reads it. */
function recolored(
	files: Readonly<Record<string, string>>,
	color: string,
): Record<string, string> {
	return Object.fromEntries(
		Object.entries(files).map(([path, content]) => [
			path,
			path.endsWith('.html') ? recolor(content, color) : content,
		]),
	);
}

/**
 * The renderer of the default e-mails in the brand's colour `color`
 * (`#rrggbb`, lower case), for a send that leaves `absent` out. It loads the
 * brandable set on first use and recolours it once per colour, before the
 * optional sections are resolved; the renderers of a colour are made per
 * combination of absent values. At most `MAX_COLOURS` colours are kept, the
 * least recently used going first.
 */
export async function brandedRenderer(
	color: string,
	absent: readonly OptionalVariable[] = [],
): Promise<MailRenderer<MailEmails>> {
	let entry = colours.get(color);
	if (entry === undefined) {
		const files = recolored(await brandableMails(), color);
		entry = colours.get(color) ?? { files, renderers: new Map() };
	}
	// Most recently used last.
	colours.delete(color);
	colours.set(color, entry);
	const oldest = colours.keys().next().value;
	if (colours.size > MAX_COLOURS && oldest !== undefined) {
		colours.delete(oldest);
	}
	const key = absent.join(',');
	let renderer = entry.renderers.get(key);
	if (renderer === undefined) {
		renderer = createMailRenderer<MailEmails>({
			files: resolveFiles(entry.files, absent),
		});
		entry.renderers.set(key, renderer);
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
	const { given, absent } = leaveOut(variables);
	return defaultRenderer(absent).render(
		name,
		given as unknown as MailEmails[K],
		{ locale },
	);
}

/** The same in the brand's colour: asynchronous, since the brandable set is loaded on demand. */
export async function renderBranded<K extends keyof MailEmails>(
	color: string,
	name: K,
	variables: RenderVariables<K> | Readonly<Record<string, string>>,
	locale: string,
): Promise<Rendered> {
	const { given, absent } = leaveOut(variables);
	return (await brandedRenderer(color, absent)).render(
		name,
		given as unknown as MailEmails[K],
		{ locale },
	);
}

/** The variables without the optional ones a send leaves out, and the names left out. */
function leaveOut(variables: Readonly<Record<string, unknown>>): {
	given: Record<string, unknown>;
	absent: OptionalVariable[];
} {
	const given: Record<string, unknown> = { ...variables };
	const absent = OPTIONAL_VARIABLES.filter((variable) => {
		const value = given[variable];
		const missing = value === undefined || value === '';
		if (missing) delete given[variable];
		return missing;
	});
	return { given, absent };
}
