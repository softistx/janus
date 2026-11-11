import { describe, expect, test } from 'bun:test';
import {
	lookup,
	systemSubject,
	systemSubjectsModule,
	withPlaceholders,
} from './system-subject';

describe('system-subject', () => {
	test('writes {name} arguments as manifest placeholders', () => {
		expect(withPlaceholders('en', 'Join {organization}')).toBe(
			'Join {{ organization }}',
		);
	});

	test('refuses anything else in braces', () => {
		expect(() =>
			withPlaceholders('en', '{n, plural, one {a} other {b}}'),
		).toThrow('invitation.subject-system may hold plain {name} arguments only');
	});

	test('reads the message of the catalogue', () => {
		expect(lookup({ invitation: { 'subject-system': 'x' } })).toBe('x');
		expect(lookup({})).toBeUndefined();
	});

	test('reads each locale built, and names a locale without one', () => {
		expect(systemSubject('en')).toBe(
			'You are invited to join {{ organization }}',
		);
		expect(systemSubject('fr')).toBe(
			'Vous êtes invité à rejoindre {{ organization }}',
		);
		expect(() => systemSubject('xx')).toThrow();
	});

	test('writes the module', () => {
		expect(systemSubjectsModule({ en: 'a' })).toContain(
			'SYSTEM_INVITATION_SUBJECT',
		);
	});
});
