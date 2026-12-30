/** `google` and `github` with the client secret in a file, and the exported reader. */

import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { json, startFake } from '../test/fake-provider';
import { approved, FLOW, serveOidc } from '../test/oidc-server';
import { github } from './github';
import { google } from './google';
import { readSecretFile } from './index';

const dir = mkdtempSync(join(tmpdir(), 'preset-secret-file-spec-'));
const file = (name: string, content: string, mode: number) => {
	const path = join(dir, name);
	writeFileSync(path, content);
	chmodSync(path, mode);
	return path;
};
const owned = file('owned', 'secret-from-a-file\n', 0o600);
const shared = file('shared', 'secret-others-can-read', 0o644);

const fake = startFake();
afterAll(() => {
	fake.close();
	rmSync(dir, { recursive: true, force: true });
});

beforeEach(() => {
	fake.calls.length = 0;
	serveOidc(fake, {
		host: 'accounts.google.com',
		issuer: 'https://accounts.google.com',
		clientId: 'client',
	});
	fake.on('github.com', '/login/oauth/access_token', () =>
		json({ access_token: 'gho_token', token_type: 'bearer' }),
	);
	fake.on('api.github.com', '/user', () => json({ id: 1, name: 'Ada' }));
	fake.on('api.github.com', '/user/emails', () => json([]));
});

const options = {
	clientId: 'client',
	redirectUri: 'https://app.example.test/callback',
	fetch: fake.fetch,
};

const presets = [
	['google', google, '/token'],
	['github', github, '/login/oauth/access_token'],
] as const;

const messageOf = (build: () => unknown): string => {
	try {
		build();
	} catch (error) {
		if (error instanceof TypeError) return error.message;
		throw error;
	}
	throw new Error('should have thrown');
};

describe.each(presets)(
	'%s with clientSecretFile',
	(name, preset, tokenPath) => {
		test("sends the file's secret, trimmed, to the token endpoint", async () => {
			const provider = preset({ ...options, clientSecretFile: owned });
			await provider.exchange({ callback: approved(), ...FLOW });
			const call = fake.calls.find((one) => one.path === tokenPath);
			expect(call?.form.get('client_secret')).toBe('secret-from-a-file');
		});

		test('refuses a file others can read, naming neither it nor the secret', () => {
			const text = messageOf(() =>
				preset({ ...options, clientSecretFile: shared }),
			);
			expect(text).toBe(
				`${name}: "clientSecretFile" must be readable by its owner only (chmod 600)`,
			);
		});

		test('refuses a secret given twice', () => {
			const both = {
				...options,
				clientSecret: 'a-value',
				clientSecretFile: owned,
			};
			// @ts-expect-error — the value or the file, never both
			expect(messageOf(() => preset(both))).toBe(
				`${name}: "clientSecret" and "clientSecretFile" cannot both be given`,
			);
		});

		test('still takes the secret as a value', () => {
			expect(() =>
				preset({ ...options, clientSecret: 'a-value' }),
			).not.toThrow();
		});
	},
);

describe('readSecretFile, from the entry point', () => {
	test('reads a file only its owner can access', () => {
		expect(readSecretFile('app', 'SECRET_FILE', owned)).toBe(
			'secret-from-a-file',
		);
		expect(messageOf(() => readSecretFile('app', 'SECRET_FILE', shared))).toBe(
			'app: "SECRET_FILE" must be readable by its owner only (chmod 600)',
		);
	});
});
