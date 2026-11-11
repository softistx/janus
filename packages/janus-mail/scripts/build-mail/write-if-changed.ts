import { readFileSync, writeFileSync } from 'node:fs';

/** Writes `source` to `path` unless it already holds it: an unchanged build leaves the tree clean. */
export function writeIfChanged(path: string, source: string): void {
	let current: string | null = null;
	try {
		current = readFileSync(path, 'utf8');
	} catch {
		current = null;
	}
	if (current !== source) writeFileSync(path, source);
}
