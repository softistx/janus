import { isStorable } from '../../stores/storable';

/** The most words a `search` keeps; the ones after them are ignored. */
export const MAX_SEARCH_WORDS = 4;

/** The longest a searched word is, in characters; the rest of it is cut. */
const MAX_WORD_LENGTH = 64;

/** Letters that fold to several characters, or to none a decomposition finds. */
const SPECIAL: ReadonlyMap<string, string> = new Map([
	['œ', 'oe'],
	['æ', 'ae'],
	['ß', 'ss'],
	['ø', 'o'],
	['đ', 'd'],
	['ð', 'd'],
	['ł', 'l'],
	['þ', 'th'],
	['ı', 'i'],
]);

/**
 * Folds a text for searching: compatibility forms and ligatures spelled out
 * (`ﬁ` is `fi`, `œ` is `oe`), lowercase, accents removed (`é` is `e`). The
 * same fold is applied to what is typed and, by a store, to what is read.
 */
export function foldSearch(text: string): string {
	return text
		.normalize('NFKD')
		.toLowerCase()
		.replace(/\p{M}/gu, '')
		.replace(/[œæßøđðłþı]/gu, (letter) => SPECIAL.get(letter) ?? letter);
}

/** Every lowercase letter of the Latin blocks that folds to one other letter, by that letter. */
const SPELLINGS: ReadonlyMap<string, string> = (() => {
	const found = new Map<string, string>();
	for (const [from, to] of [
		[0xc0, 0x24f],
		[0x1e00, 0x1eff],
	] as const) {
		for (let code = from; code <= to; code += 1) {
			const letter = String.fromCodePoint(code);
			if (letter !== letter.toLowerCase()) continue;
			const base = foldSearch(letter);
			if (base.length !== 1 || base === letter) continue;
			found.set(base, (found.get(base) ?? '') + letter);
		}
	}
	return found;
})();

const DIGRAPHS: Readonly<Record<string, string>> = {
	oe: 'œ',
	ae: 'æ',
	ss: 'ß',
};

/**
 * A regular expression source that matches a folded word **inside** a text
 * that is not folded: each letter also matches its accented spellings, `oe`
 * also `œ`. For a store that has no accent-insensitive comparison of its own
 * (MongoDB's `$regex`, PostgreSQL's `~`). The word is plain text: every ASCII
 * character that is not a letter or a digit is escaped, so `.` and `+` match
 * themselves. Case is not folded: the logins and the name keys are lowercase
 * already.
 */
export function searchPattern(word: string): string {
	const letters = Array.from(word);
	let source = '';
	for (let index = 0; index < letters.length; index += 1) {
		const letter = letters[index] as string;
		const next = letters[index + 1] ?? '';
		const pair = DIGRAPHS[letter + next];
		if (pair !== undefined) {
			source += `(?:${letter}${next}|${pair})`;
			index += 1;
			continue;
		}
		const spellings = SPELLINGS.get(letter);
		if (spellings !== undefined) source += `[${letter}${spellings}]`;
		else if (
			(letter.codePointAt(0) ?? 0) < 0x80 &&
			/[^A-Za-z0-9]/u.test(letter)
		) {
			source += `\\${letter}`;
		} else source += letter;
	}
	return source;
}

/** What a store is asked for, from the `search` a caller wrote. */
export type SearchFilter =
	| { readonly kind: 'all' }
	| { readonly kind: 'none' }
	| { readonly kind: 'words'; readonly search: readonly string[] };

/**
 * The words a store is given, from the `search` of a `list` or `count` call:
 * folded by {@link foldSearch}, split on white space, the distinct ones, at
 * most {@link MAX_SEARCH_WORDS}. `undefined`, and a text with no word, filter
 * nothing. A word no store can hold matches no user, and is answered without
 * reaching the store.
 *
 * A bare `TypeError` for a search that is not a string.
 */
export function searchFilter(search: unknown, where: string): SearchFilter {
	if (search === undefined) return { kind: 'all' };
	if (typeof search !== 'string') {
		throw new TypeError(`${where}: search must be a string, or absent`);
	}
	const words = [
		...new Set(
			foldSearch(search)
				.split(/\s+/u)
				.filter((word) => word !== '')
				.map((word) => Array.from(word).slice(0, MAX_WORD_LENGTH).join('')),
		),
	].slice(0, MAX_SEARCH_WORDS);
	if (words.length === 0) return { kind: 'all' };
	if (!words.every(isStorable)) return { kind: 'none' };
	return { kind: 'words', search: words };
}
