import { describe, expect, test } from 'bun:test';
import { passedPreheader, withPreheader } from './preheader';

const html = (line: string): string =>
	`<body><div style="display:none;">${line}  ﻿͏  ﻿</div><p>x</p></body>`;

describe('passedPreheader', () => {
	test('collapses white space to one line', () => {
		expect(passedPreheader('m', { preheader: 'a\n\n b' })).toBe('a b');
	});

	test('is undefined when none was passed', () => {
		expect(passedPreheader('m', undefined)).toBeUndefined();
		expect(passedPreheader('m', {})).toBeUndefined();
	});
});

describe('withPreheader', () => {
	test('replaces the first paragraph of the text and the hidden line', () => {
		const out = withPreheader(
			'verifyEmail',
			{ subject: 's', html: html('Old.'), text: 'Old.\n\nTitle\n' },
			'New & bold',
		);
		expect(out.text).toBe('New & bold\n\nTitle\n');
		expect(out.html).toContain('<div style="display:none;">New &amp; bold  ');
	});

	test('a text with no blank line is the preheader alone', () => {
		const out = withPreheader(
			'verifyEmail',
			{ subject: 's', html: html('Old.'), text: 'Old.' },
			'New',
		);
		expect(out.text).toBe('New');
	});

	test('throws, naming the template, when there is no hidden preheader', () => {
		expect(() =>
			withPreheader(
				'invitation',
				{ subject: 's', html: '<p>x</p>', text: 'x' },
				'Hi',
			),
		).toThrow(
			'janusMail.invitation: the e-mail holds no hidden preheader to replace — rebuild the e-mails',
		);
	});
});
