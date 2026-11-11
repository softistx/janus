import { describe, expect, test } from 'bun:test';
import { INLINE_MAILS } from './generated/inline-mails';
import {
	resolveFiles,
	resolveHtml,
	resolveManifest,
	resolveText,
} from './optional-sections';

// The marker contract of @softistx/mail-ui ("The marker contract" in its
// plugin guide), as this package resolves it before the renderer reads the
// built files.

const html =
	'<td><!--nx:if logoUrl--><img src="{{ logoUrl }}"><!--nx:end logoUrl--><!--nx:unless logoUrl-->{{ brand }}<!--nx:end logoUrl--></td>' +
	'<p><!--nx:if supportUrl--><a href="{{ supportUrl }}">Help</a><!--nx:end supportUrl--></p>';

describe('resolveHtml', () => {
	test('with every value present it keeps the if sections, drops the unless ones and every marker', () => {
		expect(resolveHtml(html, [])).toBe(
			'<td><img src="{{ logoUrl }}"></td><p><a href="{{ supportUrl }}">Help</a></p>',
		);
	});

	test('with the logo absent it keeps the wordmark and drops the image', () => {
		expect(resolveHtml(html, ['logoUrl'])).toBe(
			'<td>{{ brand }}</td><p><a href="{{ supportUrl }}">Help</a></p>',
		);
	});

	test('with the help link absent it drops the section', () => {
		expect(resolveHtml(html, ['supportUrl'])).toBe(
			'<td><img src="{{ logoUrl }}"></td><p></p>',
		);
	});

	test('a section of another name inside a removed one goes with it, the end matched by name', () => {
		const nested =
			'<!--nx:if logoUrl-->a<!--nx:if supportUrl-->b<!--nx:end supportUrl-->c<!--nx:end logoUrl-->d';
		expect(resolveHtml(nested, ['logoUrl'])).toBe('d');
		expect(resolveHtml(nested, ['supportUrl'])).toBe('acd');
		expect(resolveHtml(nested, [])).toBe('abcd');
	});

	test('reads a marker the build wrapped across two lines', () => {
		const wrapped =
			'<!--nx:if logoUrl-->a<!--nx:end\nlogoUrl--><!--nx:unless\n  logoUrl-->b<!--nx:end logoUrl-->';
		expect(resolveHtml(wrapped, [])).toBe('a');
		expect(resolveHtml(wrapped, ['logoUrl'])).toBe('b');
	});

	test('leaves no marker behind', () => {
		for (const absent of [
			[],
			['logoUrl'],
			['supportUrl'],
			['logoUrl', 'supportUrl'],
		] as const) {
			expect(resolveHtml(html, absent)).not.toContain('<!--nx:');
		}
	});
});

describe('resolveText', () => {
	const text = 'Hello\n\nSent by {{ brand }}\n\nNeed help? {{ supportUrl }}\n';

	test('drops the line of an absent value and the blank line before it', () => {
		expect(resolveText(text, ['supportUrl'])).toBe(
			'Hello\n\nSent by {{ brand }}\n\n',
		);
	});

	test('keeps everything when nothing is absent', () => {
		expect(resolveText(text, [])).toBe(text);
	});

	test('reads the placeholder whatever the spaces in the braces', () => {
		expect(resolveText('a\nb {{supportUrl}}\nc', ['supportUrl'])).toBe('a\nc');
	});
});

describe('resolveManifest', () => {
	const manifest = JSON.stringify({
		formatVersion: 1,
		emails: {
			welcome: {
				variables: ['brand', 'logoUrl', 'supportUrl'],
				urlVariables: ['logoUrl', 'supportUrl'],
			},
		},
	});

	test('drops an absent name from variables and urlVariables', () => {
		const resolved = JSON.parse(resolveManifest(manifest, ['logoUrl']));
		expect(resolved.emails.welcome.variables).toEqual(['brand', 'supportUrl']);
		expect(resolved.emails.welcome.urlVariables).toEqual(['supportUrl']);
		expect(resolved.formatVersion).toBe(1);
	});
});

describe('resolveFiles', () => {
	test('throws, naming the file, on an absent {{ x }} left outside its section', () => {
		expect(() =>
			resolveFiles({ 'en/x.html': '<p>{{ logoUrl }}</p>' }, ['logoUrl']),
		).toThrow(
			'janusMail.render: en/x.html still holds {{ logoUrl }} outside an optional section',
		);
		expect(() =>
			resolveFiles({ 'en/x.txt': 'a\nb' }, ['logoUrl']),
		).not.toThrow();
	});

	test('throws, naming the file, on a marker of another name', () => {
		const other = '<!--nx:if promoUrl-->a<!--nx:end promoUrl-->';
		expect(resolveHtml(other, [])).toBe(other);
		expect(() => resolveFiles({ 'en/x.html': other }, [])).toThrow(
			'janusMail.render: en/x.html still holds an optional-section marker that is not a logoUrl or supportUrl one — rebuild the e-mails',
		);
	});

	test('on the built e-mails: no absent placeholder and no marker is left, in any combination', () => {
		for (const absent of [
			[],
			['logoUrl'],
			['supportUrl'],
			['logoUrl', 'supportUrl'],
		] as const) {
			const files = resolveFiles(INLINE_MAILS, absent);
			expect(Object.keys(files)).toEqual(Object.keys(INLINE_MAILS));
			for (const [path, content] of Object.entries(files)) {
				expect(content).not.toContain('<!--nx:');
				for (const name of absent) {
					expect(content).not.toMatch(
						new RegExp(`\\{\\{\\s*${name}\\s*\\}\\}`),
					);
				}
				if (path.endsWith('.txt')) expect(content).not.toMatch(/\n{3,}/);
			}
			const manifest = JSON.parse(files['mail-manifest.json'] ?? '{}');
			for (const email of Object.values<{
				variables: string[];
				urlVariables: string[];
			}>(manifest.emails)) {
				for (const name of absent) {
					expect(email.variables).not.toContain(name);
					expect(email.urlVariables).not.toContain(name);
				}
			}
		}
	});
});

describe('the invitation without an inviter', () => {
	const manifestOf = (absent: Parameters<typeof resolveManifest>[1]) =>
		JSON.parse(
			resolveManifest(INLINE_MAILS['mail-manifest.json'] as string, absent),
		).emails.invitation;

	test('SYSTEM_INVITATION_SUBJECT is the subject-system message of each locale built', async () => {
		const { SYSTEM_INVITATION_SUBJECT } = await import('./optional-sections');
		for (const locale of Object.keys(SYSTEM_INVITATION_SUBJECT)) {
			const catalogue = (await Bun.file(
				new URL(`../mail/locales/${locale}.json`, import.meta.url),
			).json()) as { invitation: Record<string, string> };
			expect(SYSTEM_INVITATION_SUBJECT[locale]).toBe(
				catalogue.invitation['subject-system']?.replaceAll(
					/\{(\w+)\}/g,
					'{{ $1 }}',
				),
			);
		}
		expect(Object.keys(SYSTEM_INVITATION_SUBJECT).sort()).toEqual(['en', 'fr']);
	});

	test('swaps the subject and drops the inviter from the variables when it is absent', () => {
		const email = manifestOf(['inviter']);
		expect(email.subject.en).toBe('You are invited to join {{ organization }}');
		expect(email.subject.fr).toBe(
			'Vous êtes invité à rejoindre {{ organization }}',
		);
		expect(email.variables).not.toContain('inviter');
		expect(email.variables).toContain('systemOrganization');
	});

	test('keeps the subject and the inviter when it is given, and drops the other sentence', () => {
		const email = manifestOf(['systemOrganization']);
		expect(email.subject.en).toBe(
			'{{ inviter }} invited you to join {{ organization }}',
		);
		expect(email.variables).toContain('inviter');
		expect(email.variables).not.toContain('systemOrganization');
	});
});
