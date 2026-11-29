/** Reading a client secret from a file, never from the environment. */

import { readFileSync, statSync } from 'node:fs';
import { requireText } from './check-options';

/** The permission bits that must be clear: anything group or others hold. */
const OTHERS = 0o077;

/**
 * The secret in `path`, read once when the provider is built: the file must
 * be a regular file that only its owner can access (`chmod 600`), and hold
 * a non-empty secret (trailing whitespace is dropped). **A message names the
 * option, never the path's content**, so a refusal is safe to log. On Windows
 * the permission bits mean nothing and are not checked.
 */
export function readSecretFile(
	where: string,
	name: string,
	path: unknown,
): string {
	requireText(where, name, path);
	let info: ReturnType<typeof statSync>;
	try {
		info = statSync(path);
	} catch {
		throw new TypeError(
			`${where}: "${name}" must name a file that can be read`,
		);
	}
	if (!info.isFile()) {
		throw new TypeError(`${where}: "${name}" must name a regular file`);
	}
	if (process.platform !== 'win32' && (info.mode & OTHERS) !== 0) {
		throw new TypeError(
			`${where}: "${name}" must be readable by its owner only (chmod 600)`,
		);
	}
	let secret: string;
	try {
		secret = readFileSync(path, 'utf8').trim();
	} catch {
		throw new TypeError(
			`${where}: "${name}" must name a file that can be read`,
		);
	}
	if (secret === '') {
		throw new TypeError(
			`${where}: "${name}" must name a file that is not empty`,
		);
	}
	return secret;
}
