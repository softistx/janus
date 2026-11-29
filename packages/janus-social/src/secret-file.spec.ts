import { afterAll, describe, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSecretFile } from './secret-file';

const dir = mkdtempSync(join(tmpdir(), 'secret-file-spec-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const file = (name: string, content: string, mode: number) => {
	const path = join(dir, name);
	writeFileSync(path, content);
	chmodSync(path, mode);
	return path;
};
const read = (path: string) => readSecretFile('here', 'secretFile', path);
const message = (path: string): string => {
	try {
		read(path);
	} catch (error) {
		if (error instanceof TypeError) return error.message;
		throw error;
	}
	throw new Error('should have thrown');
};

describe('readSecretFile', () => {
	test('reads a 0600 file, trimmed', () => {
		expect(read(file('a', '  s3cret \n\n', 0o600))).toBe('s3cret');
	});

	test('accepts a 0400 file', () => {
		expect(read(file('ro', 'read-only', 0o400))).toBe('read-only');
	});

	test.each([0o640, 0o644, 0o604, 0o660])(
		'refuses mode %o, without the content in the message',
		(mode) => {
			const text = message(file(`m${mode}`, 'super-secret-value', mode));
			expect(text).toContain('"secretFile" must be readable by its owner only');
			expect(text).not.toContain('super-secret-value');
		},
	);

	test('follows a symlink to a 0600 file (a Kubernetes volume)', () => {
		const target = file('target', 'linked', 0o600);
		const link = join(dir, 'link');
		symlinkSync(target, link);
		expect(read(link)).toBe('linked');
	});

	test('a symlink to a readable-by-others file is refused', () => {
		const target = file('loose', 'x', 0o644);
		const link = join(dir, 'loose-link');
		symlinkSync(target, link);
		expect(message(link)).toContain('owner only');
	});

	test.skipIf(process.platform === 'win32')(
		'refuses a FIFO at once instead of hanging on it',
		() => {
			const fifo = join(dir, 'pipe');
			execFileSync('mkfifo', ['-m', '600', fifo]);
			expect(message(fifo)).toContain('must name a regular file');
		},
	);

	test('refuses a directory, an empty file and a missing file', () => {
		const sub = join(dir, 'sub');
		mkdirSync(sub);
		expect(message(sub)).toContain('must name a regular file');
		expect(message(file('empty', ' \n', 0o600))).toContain('is not empty');
		expect(message(join(dir, 'absent'))).toContain('does not exist');
	});

	test.skipIf(process.getuid?.() === 0)(
		'names a file this process may not read, never its path',
		() => {
			const path = file('locked', 'x', 0o000);
			const text = message(path);
			expect(text).toContain('may not read');
			expect(text).not.toContain(dir);
		},
	);

	test('refuses a value that is not text', () => {
		expect(() => readSecretFile('here', 'secretFile', 42)).toThrow(TypeError);
	});
});
