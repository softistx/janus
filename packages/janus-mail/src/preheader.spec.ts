import { describe, expect, test } from 'bun:test';
import { baseOptions, verification } from '../test/setup';
import { janusMail } from './janus-mail';
import { withPreheader } from './preheader';

// A send may set the preheader of a default e-mail: the hidden line of the
// HTML and the first paragraph of the text. Left out, the catalogue's stays.

const hidden = (html: string): string =>
	html.match(/<div style="display:none;">([^<]*)/)?.[1] ?? '';

async function sentVerification(
	sendOptions?: unknown,
): Promise<{ html: string; text: string }> {
	const options = baseOptions();
	await janusMail(options).verifyEmail(
		verification,
		{ name: 'Ada' },
		sendOptions as never,
	);
	const [sent] = options.mailer.sent;
	return { html: sent?.html ?? '', text: sent?.text ?? '' };
}

describe('the per-send preheader', () => {
	test('replaces the hidden line of the HTML and the first paragraph of the text', async () => {
		const { html, text } = await sentVerification({
			preheader: 'Two minutes to confirm <your> address & log in.',
		});
		expect(hidden(html)).toStartWith(
			'Two minutes to confirm &lt;your&gt; address &amp; log in.',
		);
		expect(hidden(html)).not.toContain('One click');
		const paragraphs = text.split(/\n{2,}/);
		expect(paragraphs[0]).toBe(
			'Two minutes to confirm <your> address & log in.',
		);
		expect(paragraphs[1]).toBe('Confirm your e-mail address');
		expect(text).not.toContain('One click');
	});

	test('left out, the catalogue text stays', async () => {
		const { html, text } = await sentVerification();
		expect(hidden(html)).toStartWith('One click to confirm your address.');
		expect(text.startsWith('One click to confirm your address.')).toBe(true);
	});

	test('works on the brand-coloured e-mails too', async () => {
		const options = {
			...baseOptions(),
			brand: { name: 'Acme', color: '#0a7d4f' },
		};
		await janusMail(options).verifyEmail(
			verification,
			{ name: 'Ada' },
			{ preheader: 'Coloured preview.' },
		);
		const [sent] = options.mailer.sent;
		expect(hidden(sent?.html ?? '')).toStartWith('Coloured preview.');
		expect(sent?.text).toStartWith('Coloured preview.\n\n');
	});

	test('a blank or non-string preheader is a TypeError naming the method', async () => {
		await expect(sentVerification({ preheader: '  ' })).rejects.toThrow(
			'janusMail.verifyEmail: preheader must be a non-empty string',
		);
		await expect(sentVerification({ preheader: 3 })).rejects.toThrow(
			'janusMail.verifyEmail: preheader must be a non-empty string',
		);
	});

	test('a custom template is given the preheader and keeps its own output', async () => {
		const seen: unknown[] = [];
		const options = {
			...baseOptions(),
			templates: {
				verifyEmail: (variables: { preheader?: string }) => {
					seen.push(variables.preheader);
					return { subject: 's', html: '<p>h</p>', text: 't' };
				},
			},
		};
		await janusMail(options).verifyEmail(
			verification,
			{ name: 'Ada' },
			{ preheader: 'Hi' },
		);
		expect(seen).toEqual(['Hi']);
		expect(options.mailer.sent[0]?.html).toBe('<p>h</p>');
	});
});

describe('withPreheader', () => {
	test('throws when the e-mail has no hidden preheader to replace', () => {
		expect(() =>
			withPreheader({ subject: 's', html: '<p>x</p>', text: 'x' }, 'Hi'),
		).toThrow(/rebuild the e-mails/);
	});
});
