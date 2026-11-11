import { describe, expect, test } from 'bun:test';
import { baseOptions, rejection } from '../test/setup';
import { janusMail } from './janus-mail';
import { janusTemplates } from './templates';

// The invitation: `@softistx/janus` has no invitation flow, so the
// application hands over every field, the link and the expiry included.
// `baseOptions()`'s clock reads 2026-09-27T11:00:00Z.

const invitee = { email: 'new@example.com', locale: 'en' };
const link = 'https://acme.example/invitations/accept?token=tok-inv-1';
const invitation = {
	inviter: 'Grace Hopper',
	organization: 'Globex',
	link,
	expiresAt: new Date('2026-09-30T11:00:00Z'),
};

describe('janusMail().invitation', () => {
	test('in English, with a role: who invited, to what, as what, the link and the expiry', async () => {
		const options = baseOptions();
		await janusMail(options).invitation(invitee, {
			...invitation,
			role: 'Editor',
		});

		const [sent] = options.mailer.sent;
		expect(options.mailer.sent).toHaveLength(1);
		expect(sent?.to).toBe('new@example.com');
		expect(sent?.subject).toBe('Grace Hopper invited you to join Globex');
		expect(sent?.html).toContain(`href="${link}"`);
		for (const part of [sent?.html, sent?.text]) {
			expect(part).toContain('Grace Hopper');
			expect(part).toContain('Globex');
			expect(part).toContain('as Editor');
			expect(part).toContain(link);
		}
		expect(sent?.text).toContain('This invitation expires in 3 days.');
	});

	test('in French, with a role', async () => {
		const options = baseOptions();
		await janusMail(options).invitation(
			{ ...invitee, locale: 'fr-CA' },
			{ ...invitation, role: 'Éditrice' },
		);

		const [sent] = options.mailer.sent;
		expect(sent?.subject).toBe('Grace Hopper vous invite à rejoindre Globex');
		expect(sent?.text).toContain('en tant que Éditrice');
		expect(sent?.text).toMatch(/Cette invitation expire dans 3\s+jours\./);
	});

	test('without a role, the sentence is whole and says no role', async () => {
		const options = baseOptions();
		const mail = janusMail(options);
		await mail.invitation(invitee, invitation);
		await mail.invitation({ ...invitee, locale: 'fr' }, invitation);
		await mail.invitation(invitee, { ...invitation, role: '' });

		const [en, fr, empty] = options.mailer.sent;
		expect(en?.text).toContain('invited you to join Globex on Acme.');
		expect(en?.text).not.toContain(' as ');
		expect(fr?.text).toContain('vous invite à rejoindre Globex sur Acme.');
		expect(fr?.text).not.toContain('en tant que');
		expect(empty?.text).toBe(en?.text);
	});

	test('with to.name it opens with a greeting, in both parts and both languages', async () => {
		const options = baseOptions();
		const mail = janusMail(options);
		await mail.invitation({ ...invitee, name: 'Ada' }, invitation);
		await mail.invitation(
			{ ...invitee, name: 'Ada', locale: 'fr' },
			invitation,
		);

		const [en, fr] = options.mailer.sent;
		for (const part of [en?.html, en?.text])
			expect(part).toContain('Hello Ada,');
		for (const part of [fr?.html, fr?.text])
			expect(part).toContain('Bonjour Ada,');
	});

	test('without a name, or with an empty one, the mail is as it was', async () => {
		const options = baseOptions();
		const mail = janusMail(options);
		await mail.invitation(invitee, invitation);
		await mail.invitation({ ...invitee, name: '' }, invitation);
		await mail.invitation({ ...invitee, locale: 'fr' }, invitation);

		const [en, empty, fr] = options.mailer.sent;
		for (const sent of [en, empty, fr]) {
			expect(sent?.html).not.toMatch(/Hello|Bonjour|nx:|\{\{/);
			expect(sent?.text).not.toMatch(/Hello|Bonjour|\{\{/);
		}
		expect(empty?.text).toBe(en?.text);
		expect(empty?.html).toBe(en?.html);
	});

	test('escapes the name in the HTML', async () => {
		const options = baseOptions();
		await janusMail(options).invitation(
			{ ...invitee, name: '<b>Ada</b>' },
			invitation,
		);
		const html = options.mailer.sent[0]?.html ?? '';
		expect(html).not.toContain('<b>Ada</b>');
		expect(html).toContain('&lt;b&gt;Ada&lt;/b&gt;');
	});

	test('the send passes its own expiry text', async () => {
		const options = baseOptions();
		await janusMail(options).invitation(invitee, invitation, {
			expiresIn: 'one week',
		});
		expect(options.mailer.sent[0]?.text).toContain(
			'This invitation expires in one week.',
		);
	});

	test('escapes the names and the role in the HTML', async () => {
		const options = baseOptions();
		await janusMail(options).invitation(invitee, {
			...invitation,
			inviter: '<b>Grace</b>',
			role: '<i>Owner</i>',
		});
		const html = options.mailer.sent[0]?.html ?? '';
		expect(html).not.toContain('<b>Grace</b>');
		expect(html).not.toContain('<i>Owner</i>');
		expect(html).toContain('&lt;i&gt;Owner&lt;/i&gt;');
	});

	describe('without an inviter (a system invitation)', () => {
		const { inviter: _inviter, ...system } = invitation;

		test('in English: no one is named, in the subject, the HTML and the text', async () => {
			const options = baseOptions();
			await janusMail(options).invitation(invitee, {
				...system,
				role: 'Editor',
			});

			const [sent] = options.mailer.sent;
			expect(sent?.subject).toBe('You are invited to join Globex');
			for (const part of [sent?.html, sent?.text]) {
				expect(part).toContain(
					'You are invited to join Globex as Editor on Acme.',
				);
				expect(part).not.toContain('invited you');
				expect(part).not.toContain('Grace');
				expect(part).toContain(link);
			}
			expect(sent?.html).not.toMatch(/nx:|\{\{/);
			expect(sent?.text).not.toMatch(/\{\{/);
		});

		test('in French', async () => {
			const options = baseOptions();
			await janusMail(options).invitation(
				{ ...invitee, locale: 'fr' },
				{ ...system, role: 'Éditrice' },
			);

			const [sent] = options.mailer.sent;
			expect(sent?.subject).toBe('Vous êtes invité à rejoindre Globex');
			for (const part of [sent?.html, sent?.text]) {
				expect(part).toContain(
					'Vous êtes invité à rejoindre Globex en tant que Éditrice sur Acme.',
				);
				expect(part).not.toContain('vous invite');
			}
			expect(sent?.html).not.toMatch(/nx:|\{\{/);
			expect(sent?.text).not.toMatch(/\{\{/);
		});

		test('the default template reads an empty inviter as none, in both sections', async () => {
			const rendered = await janusTemplates().invitation({
				brand: 'Acme',
				inviter: '',
				organization: 'Globex',
				role: '',
				link,
				expiresIn: '3 days',
				locale: 'en',
			});

			expect(rendered.subject).toBe('You are invited to join Globex');
			for (const part of [rendered.html, rendered.text]) {
				expect(part).toContain('You are invited to join Globex on Acme.');
				expect(part).not.toMatch(/nx:|\{\{/);
			}
		});

		test('an absent, undefined or empty inviter is the same mail, and one is still a mail with a greeting', async () => {
			const options = baseOptions();
			const mail = janusMail(options);
			await mail.invitation(invitee, system);
			await mail.invitation(invitee, {
				...system,
				inviter: undefined,
			} as never);
			await mail.invitation(invitee, { ...system, inviter: '' });
			await mail.invitation({ ...invitee, name: 'Ada' }, system);
			await mail.invitation(invitee, invitation);

			const [absent, undef, empty, named, withInviter] = options.mailer.sent;
			expect(undef?.html).toBe(absent?.html);
			expect(empty?.text).toBe(absent?.text);
			for (const part of [named?.html, named?.text]) {
				expect(part).toContain('Hello Ada,');
				expect(part).toContain('You are invited to join Globex on Acme.');
			}
			// With an inviter nothing of the system wording is left.
			expect(withInviter?.subject).toBe(
				'Grace Hopper invited you to join Globex',
			);
			for (const part of [withInviter?.html, withInviter?.text]) {
				expect(part).not.toContain('You are invited');
			}
		});
	});

	test('a wrong argument rejects with a TypeError naming the method and sends nothing', async () => {
		const options = baseOptions();
		const call = janusMail(options).invitation as unknown as (
			...args: unknown[]
		) => Promise<unknown>;
		const cases: [unknown[], string][] = [
			[[{}, invitation], 'email must be a string'],
			[[{ ...invitee, name: 3 }, invitation], 'name must be a string'],
			[[invitee, { ...invitation, inviter: 1 }], 'inviter must be a string'],
			[
				[invitee, { ...invitation, organization: undefined }],
				'organization must be a string',
			],
			[[invitee, { ...invitation, link: undefined }], 'link must be a string'],
			[[invitee, { ...invitation, role: 3 }], 'role must be a string'],
			[
				[invitee, { ...invitation, expiresAt: '2026-09-30' }],
				'expiresAt must be a Date',
			],
			[
				[
					invitee,
					{ ...invitation, expiresAt: new Date('2026-09-27T10:00:00Z') },
				],
				'expiresAt is past',
			],
		];
		for (const [args, message] of cases) {
			const error = await rejection(call(...args));
			expect(error).toBeInstanceOf(TypeError);
			expect((error as Error).message).toStartWith(
				`janusMail.invitation: ${message}`,
			);
		}
		expect(options.mailer.sent).toHaveLength(0);
	});
});
