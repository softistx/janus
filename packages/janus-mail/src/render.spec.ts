import { describe, expect, test } from 'bun:test';
import { sends, subjects } from '../test/render-fixtures';
import { baseOptions, partsOf } from '../test/setup';
import { janusMail } from './janus-mail';
import type { JanusMailTemplateName } from './types';

/** A line break after a colon, before a line that is an address alone. */
const ADDRESS_LINE = /:\n(?=(?:https?:\/\/|mailto:)\S+$)/gm;

/**
 * `newSignIn`'s summary in the text part, as `sends` sends it — no location
 * given: one row per line, "Label value", no blank line between.
 */
const SUMMARY_ROWS = {
	en: ['Device Firefox on macOS', 'Location Unknown', 'Time 29/09/2026 09:12'],
	fr: ['Appareil Firefox on macOS', 'Lieu Inconnu', 'Heure 29/09/2026 09:12'],
} as const;

describe('the default e-mails', () => {
	for (const template of Object.keys(sends) as JanusMailTemplateName[]) {
		for (const locale of ['en', 'fr'] as const) {
			test(`${template} in ${locale}: every placeholder filled, the brand in it`, async () => {
				const options = baseOptions();
				await sends[template](janusMail(options), locale);
				const [sent] = options.mailer.sent;
				expect(sent?.subject).toBe(subjects[template][locale]);
				for (const part of partsOf(sent)) expect(part).not.toContain('{{');
				expect(sent?.html).toContain(`lang="${locale}"`);
				expect(sent?.html).toContain('Acme');
				expect(sent?.text).toContain('Acme');
			});
		}
	}

	test('the text part breaks between paragraphs only, never mid-sentence', async () => {
		for (const template of Object.keys(sends) as JanusMailTemplateName[]) {
			for (const locale of ['en', 'fr'] as const) {
				const options = baseOptions();
				await sends[template](janusMail(options), locale);
				const text = options.mailer.sent[0]?.text ?? '';
				for (const paragraph of text.trim().split('\n\n')) {
					// The summary's rows are lines of one paragraph, checked below.
					if (
						(template === 'newSignIn' || template === 'signUpAttempted') &&
						paragraph.includes('\n')
					)
						continue;
					// An address may sit on its own line after its sentence's colon.
					expect(paragraph.replace(ADDRESS_LINE, ': ')).not.toContain('\n');
				}
			}
		}
	});

	for (const locale of ['en', 'fr'] as const) {
		test(`newSignIn in ${locale}: each summary row is its label and its value on one line`, async () => {
			const options = baseOptions();
			await sends.newSignIn(janusMail(options), locale);
			const text = options.mailer.sent[0]?.text ?? '';
			const multiline = text
				.trim()
				.split('\n\n')
				.filter((paragraph) => paragraph.includes('\n'));
			expect(multiline).toEqual([SUMMARY_ROWS[locale].join('\n')]);
		});
	}
});
