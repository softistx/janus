import { describe, expect, test } from 'bun:test';
import { baseOptions } from '../test/setup';
import { janusMail } from './janus-mail';
import { defaultRenderer } from './mails';

// `brand` as a name, or { name, color, logoUrl, supportUrl }: checked when janusMail()
// is called, passed to the templates only when set, and shown by the default
// e-mails.

const logoUrl = 'https://acme.example/logo.png';
const supportUrl = 'mailto:help@acme.example';
const ada = { name: 'Ada', email: 'ada@example.com', locale: 'en' };

function wire(brand: unknown) {
	return () => janusMail({ ...baseOptions(), brand } as never);
}

describe('brand as an object', () => {
	test('a name alone, a name with a logo, with a help link, with both are accepted', () => {
		for (const brand of [
			'Acme',
			{ name: 'Acme' },
			{ name: 'Acme', logoUrl },
			{ name: 'Acme', supportUrl },
			{ name: 'Acme', logoUrl, supportUrl: 'https://acme.example/help' },
		]) {
			expect(wire(brand)).not.toThrow();
		}
	});

	test.each([
		['an object without a name', { logoUrl }],
		['a blank name', { name: ' ' }],
		['a number', 42],
		['an array', ['Acme']],
	])('%s is a TypeError', (_what, brand) => {
		expect(wire(brand)).toThrow(
			new TypeError(
				"janusMail: brand must be the name the e-mails show, as 'Acme', or { name: 'Acme', color, logoUrl, supportUrl }",
			),
		);
	});

	test.each([
		['logoUrl', 42, 'an absolute http(s) URL'],
		['logoUrl', '/logo.png', 'an absolute http(s) URL'],
		['logoUrl', 'mailto:logo@acme.example', 'an absolute http(s) URL'],
		['logoUrl', '', 'an absolute http(s) URL'],
		['supportUrl', 'help', 'an absolute http(s) URL or a mailto: address'],
		[
			'supportUrl',
			'javascript:alert(1)',
			'an absolute http(s) URL or a mailto: address',
		],
	])(
		'brand.%s of %p is a TypeError that never echoes the value',
		(key, value, hint) => {
			expect(wire({ name: 'Acme', [key]: value })).toThrow(
				new TypeError(`janusMail: brand.${key} must be ${hint}, or left out`),
			);
		},
	);
});

describe('a field that is not a brand field', () => {
	test.each(['logo', 'logourl', 'support', 'url'])(
		'brand.%s is a TypeError naming the key',
		(key) => {
			expect(wire({ name: 'Acme', [key]: 'https://acme.example/x' })).toThrow(
				new TypeError(
					`janusMail: brand.${key} is not a brand field — use name, color, logoUrl or supportUrl`,
				),
			);
		},
	);
});

describe('what the templates are given', () => {
	function captured(brand: unknown) {
		const seen: Record<string, unknown>[] = [];
		const options = {
			...baseOptions(),
			brand,
			templates: {
				welcome: (variables: Record<string, unknown>) => {
					seen.push(variables);
					return { subject: 's', html: '<p>h</p>', text: 't' };
				},
			},
		};
		return {
			seen,
			send: () => janusMail(options as never).welcome(ada),
		};
	}

	test('logoUrl and supportUrl only when they are set', async () => {
		const both = captured({ name: 'Acme', logoUrl, supportUrl });
		await both.send();
		expect(both.seen[0]).toMatchObject({ brand: 'Acme', logoUrl, supportUrl });

		const none = captured('Acme');
		await none.send();
		expect(none.seen[0]).not.toHaveProperty('logoUrl');
		expect(none.seen[0]).not.toHaveProperty('supportUrl');

		const logo = captured({ name: 'Acme', logoUrl });
		await logo.send();
		expect(logo.seen[0]).toHaveProperty('logoUrl', logoUrl);
		expect(logo.seen[0]).not.toHaveProperty('supportUrl');
	});

	test('the brand name stays text when the brand is an object', async () => {
		const run = captured({ name: 'Acme', logoUrl });
		await run.send();
		expect(run.seen[0]?.['brand']).toBe('Acme');
	});
});

describe('the default e-mails', () => {
	async function sentWith(brand: unknown) {
		const options = { ...baseOptions(), brand } as never as ReturnType<
			typeof baseOptions
		>;
		await janusMail(options).welcome(ada);
		const [sent] = options.mailer.sent;
		return sent;
	}

	test('with a logo, the header is the image, the name its alt; the help link is in both parts', async () => {
		const sent = await sentWith({ name: 'Acme', logoUrl, supportUrl });
		expect(sent?.html).toContain(`src="${logoUrl}"`);
		expect(sent?.html).toContain('alt="Acme"');
		expect(sent?.html).toContain(`href="${supportUrl}"`);
		expect(sent?.html).toContain('Need help?');
		expect(sent?.text).toContain(`Need help? ${supportUrl}`);
		expect(sent?.html).not.toContain('<!--nx:');
	});

	test('without them, the header is the name and there is no help line', async () => {
		for (const brand of ['Acme', { name: 'Acme' }]) {
			const sent = await sentWith(brand);
			expect(sent?.html).not.toContain('<img');
			expect(sent?.html).not.toContain('Need help');
			expect(sent?.text).not.toContain('Need help');
			expect(sent?.html).not.toContain('<!--nx:');
			expect(sent?.text).toContain('Sent by Acme');
		}
	});

	test('the logo alone leaves the help line out, and the help link alone the image', async () => {
		const logo = await sentWith({ name: 'Acme', logoUrl });
		expect(logo?.html).toContain(`src="${logoUrl}"`);
		expect(logo?.html).not.toContain('Need help');
		const help = await sentWith({ name: 'Acme', supportUrl });
		expect(help?.html).not.toContain('<img');
		expect(help?.text).toContain('Need help?');
	});

	test('escapes nothing it should not: the URL arrives unchanged in the image', async () => {
		const url = 'https://cdn.acme.example/logo.png?v=2&w=120';
		const sent = await sentWith({ name: 'Acme', logoUrl: url });
		expect(sent?.html).toContain('v=2&amp;w=120');
	});

	test('one renderer per set of absent values, memoised', () => {
		expect(defaultRenderer([])).toBe(defaultRenderer([]));
		expect(defaultRenderer(['logoUrl'])).toBe(defaultRenderer(['logoUrl']));
		expect(defaultRenderer(['logoUrl'])).not.toBe(defaultRenderer([]));
		expect(defaultRenderer(['logoUrl', 'supportUrl'])).not.toBe(
			defaultRenderer(['supportUrl']),
		);
	});
});
