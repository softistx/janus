#!/usr/bin/env bun
/**
 * Refuses a type-safety count that no longer matches the files it counts.
 *
 * Type safety is what the compiler rejects, so each package says how many
 * refusals it has: the README's "Type safety, counted" section opens with
 * "<Number in words> plausible mistakes", and a `test/types/<folder>/` that
 * carries a `fixtures.ts` repeats its own total there ("**Forty-five
 * plausible mistakes, …**"). The measure is the number of
 * `// @ts-expect-error` directive lines under `test/types/`; a mention of the
 * word in a doc comment is not a case. The stated numbers are written by hand,
 * so this runs with the other checks and fails when they drift (#623: 171
 * stated, 172 grepped because a comment says "`@ts-expect-error`").
 */

import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');

const UNITS = [
	'zero',
	'one',
	'two',
	'three',
	'four',
	'five',
	'six',
	'seven',
	'eight',
	'nine',
	'ten',
	'eleven',
	'twelve',
	'thirteen',
	'fourteen',
	'fifteen',
	'sixteen',
	'seventeen',
	'eighteen',
	'nineteen',
];
const TENS = [
	'',
	'',
	'twenty',
	'thirty',
	'forty',
	'fifty',
	'sixty',
	'seventy',
	'eighty',
	'ninety',
];

const isNumberWord = (word: string) =>
	word === 'and' ||
	word === 'hundred' ||
	UNITS.includes(word) ||
	TENS.includes(word);

/** "Three hundred and three" → 303; `null` when the words are not a number below a thousand. */
export function numberFromWords(words: string): number | null {
	const tokens = words
		.toLowerCase()
		.split(/[\s-]+/)
		.filter(Boolean);
	if (tokens.length === 0 || !tokens.every(isNumberWord)) return null;
	let total = 0;
	let seen = false;
	for (const token of tokens) {
		if (token === 'and') continue;
		seen = true;
		if (token === 'hundred') total = Math.max(total, 1) * 100;
		else if (TENS.includes(token)) total += TENS.indexOf(token) * 10;
		else total += UNITS.indexOf(token);
	}
	return seen ? total : null;
}

/** The number a text states just before "plausible mistakes", or `null` when it states none. */
export function statedCount(text: string): number | null {
	const plain = text.replace(/[*`>]/g, ' ').replace(/\s+/g, ' ');
	const at = plain.indexOf(' plausible mistakes');
	if (at === -1) return null;
	const words = plain.slice(0, at).split(' ').filter(Boolean);
	const number: string[] = [];
	while (words.length > 0) {
		const word = words[words.length - 1] as string;
		if (!word.split('-').every((part) => isNumberWord(part.toLowerCase())))
			break;
		number.unshift(words.pop() as string);
	}
	while (number[0]?.toLowerCase() === 'and') number.shift();
	return numberFromWords(number.join(' '));
}

/** The `// @ts-expect-error` directives in a source text, not the mentions of the word. */
export function measuredCount(source: string): number {
	return source
		.split('\n')
		.filter((line) => /^\s*\/\/\s*@ts-expect-error\b/.test(line)).length;
}

/** The totals "Cases … of the <words>" headers state: the number in words after "of the". */
export function headerTotals(source: string): number[] {
	const plain = source.replace(/\n\s*\*/g, ' ');
	const found: number[] = [];
	for (const match of plain.matchAll(
		/\bCases? [^.]*? of the\s+((?:[A-Za-z]+[ -])*[A-Za-z]+?)(?= —|\.|,)/g,
	)) {
		const total = numberFromWords(match[1] as string);
		if (total !== null) found.push(total);
	}
	return found;
}

/** The text of a README's "Type safety, counted" section. */
export function countedSection(readme: string): string | null {
	const start = readme.search(/^## Type safety, counted\s*$/m);
	if (start === -1) return null;
	const rest = readme.slice(start).replace(/^## .*\n/, '');
	const next = rest.search(/^## /m);
	return next === -1 ? rest : rest.slice(0, next);
}

export interface Folder {
	/** Totals that the "Cases … of the <words>" headers of the folder's files state. */
	readonly headers?: readonly number[];
	/** `packages/janus/test/types` or `packages/janus/test/types/port`. */
	readonly path: string;
	readonly measured: number;
	/** What the README (package level) or `fixtures.ts` (sub-folder) states; `null` when it states none. */
	readonly stated: number | null;
}

/** One line per count that is stated and does not equal the measure. */
export function refusals(
	folders: readonly Folder[],
	missing: readonly string[] = [],
): string[] {
	return [
		...missing.map(
			(path) =>
				`${path}: has test/types but no "Type safety, counted" count in its README`,
		),
		...folders.flatMap(({ path, measured, stated, headers = [] }) => [
			...(stated === null
				? path.endsWith('/types')
					? []
					: [`${path}/fixtures.ts states no count`]
				: stated === measured
					? []
					: [
							`${path}: states ${stated}, measures ${measured} @ts-expect-error`,
						]),
			...headers
				.filter((total) => total !== measured)
				.map(
					(total) =>
						`${path}: a "Cases … of the" header states ${total}, the folder measures ${measured}`,
				),
		]),
	];
}

async function sourcesUnder(dir: string): Promise<string[]> {
	const found: string[] = [];
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) found.push(...(await sourcesUnder(path)));
		else if (entry.name.endsWith('.ts'))
			found.push(await Bun.file(path).text());
	}
	return found;
}

const total = async (dir: string) =>
	(await sourcesUnder(dir)).reduce((sum, one) => sum + measuredCount(one), 0);

/** Every `packages/*` with a `test/types`, as the check reads it. */
export async function read(
	root: string,
): Promise<{ folders: Folder[]; missing: string[] }> {
	const folders: Folder[] = [];
	const missing: string[] = [];
	for (const pkg of await readdir(join(root, 'packages'))) {
		const types = join(root, 'packages', pkg, 'test', 'types');
		const shown = `packages/${pkg}/test/types`;
		let entries: import('node:fs').Dirent[];
		try {
			entries = await readdir(types, { withFileTypes: true });
		} catch {
			continue;
		}
		const readme = Bun.file(join(root, 'packages', pkg, 'README.md'));
		const section = (await readme.exists())
			? countedSection(await readme.text())
			: null;
		const stated = section === null ? null : statedCount(section);
		if (stated === null) missing.push(`packages/${pkg}`);
		folders.push({ path: shown, measured: await total(types), stated });
		for (const entry of entries.filter((one) => one.isDirectory())) {
			const fixtures = Bun.file(join(types, entry.name, 'fixtures.ts'));
			if (!(await fixtures.exists())) continue;
			const sub = join(types, entry.name);
			folders.push({
				path: `${shown}/${entry.name}`,
				measured: await total(sub),
				stated: statedCount(await fixtures.text()),
				headers: (await sourcesUnder(sub)).flatMap(headerTotals),
			});
		}
	}
	return { folders, missing };
}

if (import.meta.main) {
	const { folders, missing } = await read(ROOT);
	const found = refusals(folders, missing);
	for (const line of found) console.error(line);
	process.exit(found.length === 0 ? 0 : 1);
}
