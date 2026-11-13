import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	EXPECTED_EMAILS,
	emailsProblem,
	formatProblem,
	inlineMailsModule,
	localesModule,
} from './build-mail';
import {
	setsProblem,
	slotLeakProblem,
	slotMissingProblem,
} from './build-mail/sets';

describe('emailsProblem', () => {
	const built = (emails: readonly string[]) => ({
		locales: ['en', 'fr'],
		emails: Object.fromEntries(emails.map((email) => [email, {}])),
	});

	test('holds for exactly the seventeen e-mails, in any order', () => {
		expect(emailsProblem(built([...EXPECTED_EMAILS].reverse()))).toBeNull();
	});

	test('refuses an e-mail too many, one missing, or none', () => {
		expect(
			emailsProblem(built([...EXPECTED_EMAILS, 'account-deleted'])),
		).toStartWith(
			'build-mail: the build holds account-deleted, api-key-expiring, confirm-action, confirm-new-email, email-changed, invitation, magic-link, new-sign-in, passkey-added, passkey-removed, password-changed, recovery-code-used, reset-password, sign-in-code, sign-up-attempted, social-linked, social-unlinked, two-factor-disabled, two-factor-enabled, verify-email, welcome, ',
		);
		expect(emailsProblem(built(EXPECTED_EMAILS.slice(1)))).not.toBeNull();
		expect(emailsProblem(built([]))).toStartWith(
			'build-mail: the build holds no e-mail, ',
		);
	});
});

describe('formatProblem', () => {
	const built = (formatVersion?: unknown) => ({
		...(formatVersion === undefined ? {} : { formatVersion }),
		locales: ['en', 'fr'],
		emails: {},
	});

	test('holds for the format @softistx/mail-i18n writes, when the peer floor reads it', () => {
		expect(formatProblem(built(1), 1)).toBeNull();
	});

	test('refuses a manifest of another format than the one written: a mails/ left by another build', () => {
		expect(formatProblem(built(2), 1)).toBe(
			'build-mail: mails/mail-manifest.json is manifest format 2, where @softistx/mail-i18n writes 1 — a mails/ left by another build; run the build again',
		);
		expect(formatProblem(built(), 1)).toStartWith(
			'build-mail: mails/mail-manifest.json is manifest format undefined, ',
		);
		expect(formatProblem(built('1'), 1)).not.toBeNull();
	});

	test("refuses a format newer than the peer's floor reads", () => {
		expect(formatProblem(built(3), 3, 2)).toBe(
			"build-mail: mails/mail-manifest.json is manifest format 3, and @softistx/mail 1.5.0, the peer's floor, reads up to 2 — raise the @softistx/mail peer's floor to the first version that reads it",
		);
		expect(formatProblem(built(3), 3, 3)).toBeNull();
	});
});

describe('localesModule', () => {
	test('writes the locales as a const tuple and their union', () => {
		const source = localesModule(['en', 'fr']);
		expect(source).toContain("export const LOCALES = ['en', 'fr'] as const;");
		expect(source).toContain(
			'export type JanusMailLocale = (typeof LOCALES)[number];',
		);
		expect(source.endsWith('\n')).toBe(true);
	});
});

describe('inlineMailsModule', () => {
	test('writes each file as a string, sorted by path', async () => {
		const source = inlineMailsModule({
			'fr/b.txt': 'deux "quoted"\nligne',
			'en/a.html': '<p>one</p>',
		});
		expect(source.indexOf('"en/a.html"')).toBeLessThan(
			source.indexOf('"fr/b.txt"'),
		);
		const dir = mkdtempSync(join(tmpdir(), 'inline-mails-spec-'));
		try {
			const file = join(dir, 'inline.ts');
			await Bun.write(file, source);
			const { INLINE_MAILS } = await import(file);
			expect(INLINE_MAILS).toEqual({
				'en/a.html': '<p>one</p>',
				'fr/b.txt': 'deux "quoted"\nligne',
			});
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	test('is empty for no file', () => {
		expect(inlineMailsModule({})).toContain('INLINE_MAILS');
	});
});

describe('the two sets', () => {
	const manifest = (variables: string[]) => ({
		locales: ['en'],
		emails: { welcome: { variables } },
	});

	test('setsProblem holds for equal manifests and refuses a difference', () => {
		expect(setsProblem(manifest(['brand']), manifest(['brand']))).toBeNull();
		expect(setsProblem(manifest(['brand']), manifest(['name']))).toStartWith(
			'build-mail: the neutral and the brandable sets differ',
		);
	});

	test('slotLeakProblem fails a neutral set holding #f10d, in any case', () => {
		expect(slotLeakProblem({ 'en/a.html': 'color:#27272a' })).toBeNull();
		expect(slotLeakProblem({ 'en/a.html': 'color:#F10D10' })).toContain(
			'en/a.html',
		);
	});

	test('slotMissingProblem fails a brandable set whose HTML holds no slot', () => {
		expect(
			slotMissingProblem({ 'en/a.html': '#f10d10', 'en/a.txt': 'x' }),
		).toBeNull();
		expect(slotMissingProblem({ 'en/a.html': '#27272a' })).toContain(
			'en/a.html',
		);
	});

	test('inlineMailsModule names the brandable set', () => {
		const source = inlineMailsModule(
			{},
			{ name: 'INLINE_MAILS_BRANDABLE', from: 'x/', doc: 'd' },
		);
		expect(source).toContain('export const INLINE_MAILS_BRANDABLE');
	});
});
