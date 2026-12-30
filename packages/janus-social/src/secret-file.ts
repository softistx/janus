/** Reading a client secret from a file, never from the environment. */

import {
	closeSync,
	constants,
	fstatSync,
	openSync,
	readFileSync,
} from 'node:fs';
import { requireText } from './check-options';
import type { ProviderCredentials, SecretSource } from './options';

/** The permission bits that must be clear: anything group or others hold. */
const OTHERS = 0o077;

/**
 * The secret in `path`, read once when the provider is built: the file must
 * be a regular file that only its owner can access (`chmod 600` or `0400`),
 * owned by the process's user when the platform says who that is, and hold a
 * non-empty secret (surrounding whitespace is dropped). The file is opened once
 * and checked through that descriptor, so what is checked is what is read.
 * **A symlink is followed** (a Kubernetes secret volume is one); the checks
 * apply to its target. **A message names the option, never the path or the
 * file's content**, so a refusal is safe to log. On Windows the permission
 * bits and the owner mean nothing and are not checked.
 */
export function readSecretFile(
	where: string,
	name: string,
	path: unknown,
): string {
	requireText(where, name, path);
	const refuse = (why: string) => new TypeError(`${where}: "${name}" ${why}`);
	let fd: number;
	try {
		// O_NONBLOCK: a FIFO then opens at once and is refused as not a regular file.
		fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
	} catch (failure) {
		const code =
			failure instanceof Error && 'code' in failure ? failure.code : undefined;
		throw refuse(
			code === 'ENOENT'
				? 'names a file that does not exist'
				: code === 'EACCES' || code === 'EPERM'
					? 'names a file this process may not read'
					: 'must name a file that can be read',
		);
	}
	try {
		const info = fstatSync(fd);
		if (!info.isFile()) throw refuse('must name a regular file');
		if (process.platform !== 'win32') {
			if ((info.mode & OTHERS) !== 0) {
				throw refuse('must be readable by its owner only (chmod 600)');
			}
			const owner = process.getuid?.();
			if (owner !== undefined && info.uid !== owner) {
				throw refuse('must be owned by the user this process runs as');
			}
		}
		let secret: string;
		try {
			secret = readFileSync(fd, 'utf8').trim();
		} catch {
			throw refuse('must name a file that can be read');
		}
		if (secret === '') throw refuse('must name a file that is not empty');
		return secret;
	} finally {
		closeSync(fd);
	}
}

/**
 * A preset's options with `clientSecretFile` read into `clientSecret`. Without
 * a file they are answered as given, so a missing secret is refused by the
 * preset's own check; with both, a `TypeError`.
 */
export function withFileSecret<Options extends ProviderCredentials>(
	where: string,
	options: SecretSource<Options>,
): Options {
	if (options.clientSecretFile === undefined) return options as Options;
	const { clientSecretFile, clientSecret, ...rest } = options;
	if (clientSecret !== undefined) {
		throw new TypeError(
			`${where}: "clientSecret" and "clientSecretFile" cannot both be given`,
		);
	}
	return {
		...rest,
		clientSecret: readSecretFile(where, 'clientSecretFile', clientSecretFile),
	} as unknown as Options;
}
