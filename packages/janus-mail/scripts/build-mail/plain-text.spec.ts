import { describe, expect, test } from 'bun:test';
import { tidyText } from './plain-text';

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
