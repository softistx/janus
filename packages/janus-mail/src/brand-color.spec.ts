import { describe, expect, test } from 'bun:test';
import { brandColors, contrast } from '@softistx/mail/brand-color';
import { baseOptions } from '../test/setup';
import { INLINE_MAILS } from './generated/inline-mails';
import { INLINE_MAILS_BRANDABLE } from './generated/inline-mails-brandable';
import { janusMail } from './janus-mail';
import { brandedRenderer, MAX_COLOURS } from './mails';

// `brand.color`: an optional `#rrggbb` that colours the button and the links,
// from the brandable set recoloured at send time. Without it, the neutral set
// is sent as it was built.

const ada = { name: 'Ada', email: 'ada@example.com', locale: 'en' };
const NEUTRAL_BUTTON = '#27272a';

async function welcome(brand: unknown, locale = 'en') {
	const options = { ...baseOptions(), brand } as never as ReturnType<
		typeof baseOptions
	>;
	await janusMail(options).welcome({ ...ada, locale });
	const [sent] = options.mailer.sent;
	return { html: sent?.html ?? '', text: sent?.text ?? '' };
}

describe('without brand.color', () => {
	test('the neutral button stays, whatever the form of brand', async () => {
		const plain = await welcome('Acme');
		expect(plain.html).toContain(NEUTRAL_BUTTON);
		expect(plain.html).not.toContain('nx:brand-colors');
		expect((await welcome({ name: 'Acme' })).html).toBe(plain.html);
		expect((await welcome({ name: 'Acme', color: undefined })).html).toBe(
			plain.html,
		);
	});

	test('the neutral set holds no reserved slot colour', () => {
		for (const [path, content] of Object.entries(INLINE_MAILS)) {
			expect({ path, leak: /#f10d/i.test(content) }).toEqual({
				path,
				leak: false,
			});
		}
	});

	test('the brandable set holds them in every HTML file', () => {
		for (const [path, content] of Object.entries(INLINE_MAILS_BRANDABLE)) {
			if (path.endsWith('.html')) expect(content).toMatch(/#f10d/i);
		}
	});
});

describe('with brand.color', () => {
	test.each(['#0f766e', '#6366f1', '#ffeb3b', '#111827', '#B91C1C'])(
		'%s colours the button and reaches AA, in both locales',
		async (color) => {
			const tokens = brandColors(color.toLowerCase());
			expect(
				contrast(
					tokens['color-primary-foreground'] as string,
					tokens['color-primary'] as string,
				),
			).toBeGreaterThanOrEqual(4.5);
			expect(
				contrast(
					tokens['color-primary-foreground-dark'] as string,
					tokens['color-primary-dark'] as string,
				),
			).toBeGreaterThanOrEqual(4.5);
			for (const locale of ['en', 'fr']) {
				const { html } = await welcome({ name: 'Acme', color }, locale);
				expect(html).toContain(tokens['color-primary'] as string);
				expect(html).toContain(tokens['color-primary-foreground'] as string);
				expect(html).not.toContain(NEUTRAL_BUTTON);
			}
		},
	);

	test('an upper-case colour is the same as its lower-case twin', async () => {
		const upper = await welcome({ name: 'Acme', color: '#0F766E' });
		const lower = await welcome({ name: 'Acme', color: '#0f766e' });
		expect(upper.html).toBe(lower.html);
	});

	test('no sentinel, no marker, no unfilled value is left', async () => {
		const options = {
			...baseOptions(),
			brand: {
				name: 'Acme',
				color: '#0f766e',
				logoUrl: 'https://acme.example/logo.png',
				supportUrl: 'mailto:help@acme.example',
			},
		} as never as ReturnType<typeof baseOptions>;
		const mail = janusMail(options);
		await mail.welcome(ada);
		await mail.welcome({ ...ada, locale: 'fr' });
		for (const sent of options.mailer.sent) {
			for (const part of [sent.html, sent.text]) {
				expect(part).not.toMatch(/#f10d/i);
				expect(part).not.toContain('nx:brand-colors');
				expect(part).not.toContain('<!--nx:');
				expect(part).not.toContain('{{');
			}
		}
	});

	test('the optional sections still resolve in the coloured set', async () => {
		const bare = await welcome({ name: 'Acme', color: '#0f766e' });
		expect(bare.html).not.toContain('Need help?');
		const full = await welcome({
			name: 'Acme',
			color: '#0f766e',
			supportUrl: 'mailto:help@acme.example',
		});
		expect(full.html).toContain('Need help?');
	});

	test('two colours do not share a render', async () => {
		const teal = await welcome({ name: 'Acme', color: '#0f766e' });
		const indigo = await welcome({ name: 'Acme', color: '#6366f1' });
		expect(teal.html).not.toBe(indigo.html);
	});
});

describe('a colour that is refused', () => {
	test.each([
		'#fff',
		'teal',
		'0f766e',
		'#0f766',
		'#0f766e0',
		'rgb(0,0,0)',
		7,
		null,
		'',
	])('brand.color %p is a TypeError, at wiring', (color) => {
		expect(() =>
			janusMail({ ...baseOptions(), brand: { name: 'Acme', color } } as never),
		).toThrow(
			new TypeError(
				'janusMail: brand.color must be a colour as #rrggbb, or left out',
			),
		);
	});
});

describe('the colour cache', () => {
	test('keeps the renderer of a colour, and drops the least recently used past the cap', async () => {
		const first = await brandedRenderer('#010203');
		expect(await brandedRenderer('#010203')).toBe(first);
		for (let i = 0; i < MAX_COLOURS; i++) {
			await brandedRenderer(`#0a0b${i.toString(16).padStart(2, '0')}`);
		}
		expect(await brandedRenderer('#010203')).not.toBe(first);
	});
});
