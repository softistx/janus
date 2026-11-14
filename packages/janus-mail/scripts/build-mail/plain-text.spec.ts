import { describe, expect, test } from 'bun:test';
import { decodeEntities } from './entities';
import {
	checkTidied,
	preheaderOf,
	tidyText,
	titleOf,
	withPreheader,
} from './plain-text';
import { joinRows } from './summary-rows';

const verify = [
	'One click to confirm your address.',
	'{{ brand }}',
	'→',
	'Confirm your e-mail address',
	'Hello {{ name }},',
	'Confirm my address',
	'{{ link }}\n\nThis link expires in {{ expiresIn }}.',
	'If the button does not work, open this link:\n{{ link }}',
	'Sent by {{ brand }}',
].join('\n\n');

describe('tidyText', () => {
	test('drops the brand line and the glyph line before the title', () => {
		const out = tidyText(verify);
		expect(
			out.startsWith('One click to confirm your address.\n\nConfirm your'),
		).toBe(true);
		expect(out).not.toContain('→');
	});

	test('keeps the brand placeholder in the footer', () => {
		expect(tidyText(verify)).toContain('Sent by {{ brand }}');
	});

	test('drops the repeated link and its sentence, in any language', () => {
		const out = tidyText(
			verify.replace(
				'If the button does not work, open this link:',
				'Si le bouton ne fonctionne pas, ouvrez ce lien :',
			),
		);
		expect(out.match(/\{\{ link \}\}/g)).toHaveLength(1);
		expect(out).not.toContain('Si le bouton');
	});

	test('leaves a text with no header lines and no repeat unchanged', () => {
		const plain = 'Your code\n\n{{ code }}\n';
		expect(tidyText(plain)).toBe(plain);
	});
});

describe('the title guard', () => {
	const html =
		'<html><h1 style="x">Confirm your <b>e-mail</b> address</h1></html>';

	test('reads the title from the h1', () => {
		expect(titleOf(html)).toBe('Confirm your e-mail address');
		expect(titleOf('<p>none</p>')).toBeNull();
	});

	test('decodes named and numeric entities in the title', () => {
		expect(
			titleOf('<h1>Cl&#xe9; d&rsquo;acc&#232;s &#97;jout&#233;e</h1>'),
		).toBe('Clé d’accès ajoutée');
		expect(decodeEntities('a&nbsp;&amp;&#8217;&#x2019;&unknown;')).toBe(
			'a\u00a0&’’&unknown;',
		);
	});

	test('passes while the tidied text holds the title', () => {
		expect(() => checkTidied('a.txt', tidyText(verify), html)).not.toThrow();
	});

	test('throws, naming the file, when the title is gone', () => {
		expect(() => checkTidied('a.txt', 'Hello {{ name }},\n', html)).toThrow(
			/a\.txt dropped its title "Confirm your e-mail address"/,
		);
	});

	test('an e-mail with no h1 is not checked', () => {
		expect(() => checkTidied('a.txt', 'x\n', '<p>x</p>')).not.toThrow();
	});
});

describe('the preheader of the text', () => {
	const filler = '&#8199;&#65279;&#847; '.repeat(5);
	const html = `<body><div style="display:none;">{{ preheader }}${filler}&nbsp;</div><h1>T</h1></body>`;

	test('reads the hidden line without its entity-encoded filler', () => {
		expect(preheaderOf(html)).toBe('{{ preheader }}');
		expect(preheaderOf('<h1>T</h1>')).toBeNull();
	});

	test('puts it back above a text that lost it, once', () => {
		const text = '{{ brand }}\n\nT\n';
		const put = withPreheader(text, html);
		expect(put).toBe('{{ preheader }}\n\n{{ brand }}\n\nT\n');
		expect(withPreheader(put, html)).toBe(put);
		expect(tidyText(put)).toBe('{{ preheader }}\n\nT\n');
	});
});

describe('joinRows', () => {
	const html =
		'<table><tr><td>Device</td><td>{{ device }}</td></tr><tr><td>Time</td><td>{{ time }}</td></tr></table>';

	test('folds the paragraphs of the HTML rows back into one line each', () => {
		const text = 'Intro\n\nDevice\n{{ device }}\n\nTime\n{{ time }}\n\nEnd\n';
		expect(joinRows(text, html)).toBe(
			'Intro\n\nDevice {{ device }}\nTime {{ time }}\n\nEnd\n',
		);
	});

	test('leaves a text without rows, and a paragraph that is no row, alone', () => {
		expect(joinRows('A\n{{ x }}\n', html)).toBe('A\n{{ x }}\n');
		expect(joinRows('A\n', '<p>none</p>')).toBe('A\n');
	});
});
