import { describe, expect, test } from 'bun:test';
import { checkTidied, tidyText, titleOf } from './plain-text';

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
