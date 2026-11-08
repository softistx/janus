import { describe, expect, test } from 'bun:test';
import { name } from '../test/render-fixtures';
import {
	baseOptions,
	reset,
	signIn,
	signInLink,
	verification,
} from '../test/setup';
import { janusMail } from './janus-mail';

describe("the default e-mails' content", () => {
	test('the text part prints the action link once, with no button sentence', async () => {
		const options = baseOptions();
		await janusMail(options).magicLink(signInLink);
		const text = options.mailer.sent[0]?.text ?? '';
		const address = 'https://acme.example/sign-in/link?token=tok-link-789';
		expect(text.split(address)).toHaveLength(2);
		expect(text).toMatch(
			new RegExp(`Sign in\\n\\n${address.replace(/[.?]/g, '\\$&')}\\n`),
		);
		expect(text).not.toContain('If the button does not work');
	});

	test('a value is HTML-escaped in the html, and written as is in the text', async () => {
		const options = baseOptions();
		await janusMail(options).verifyEmail(verification, { name });
		const [sent] = options.mailer.sent;
		expect(sent?.html).toContain('Ada &lt;3');
		expect(sent?.html).not.toContain('Ada <3');
		expect(sent?.text).toContain('Ada <3');
	});

	test('the brand is text: markup in it is escaped, never rendered', async () => {
		const options = { ...baseOptions(), brand: '<b>Acme</b> & co' };
		await janusMail(options).signInCode(signIn);
		const [sent] = options.mailer.sent;
		expect(sent?.html).toContain('&lt;b&gt;Acme&lt;/b&gt; &amp; co');
		expect(sent?.html).not.toContain('<b>Acme</b>');
		expect(sent?.text).toContain('<b>Acme</b> & co');
	});

	test('each link is the one `links` made from the issued token', async () => {
		const options = baseOptions();
		const mail = janusMail(options);
		await mail.verifyEmail(verification, { name: 'Ada' });
		await mail.resetPassword(reset, { name: 'Ada' });
		await mail.passwordChanged({ name: 'Ada', email: 'ada@example.com' });
		await mail.twoFactorEnabled({ name: 'Ada', email: 'ada@example.com' });
		await mail.twoFactorDisabled({ name: 'Ada', email: 'ada@example.com' });
		await mail.welcome({ name: 'Ada', email: 'ada@example.com' });
		const [verify, resetMail, changed, enabled, disabled, welcome] =
			options.mailer.sent;
		expect(verify?.html).toContain(
			'https://acme.example/verify?token=tok-verify-123',
		);
		expect(verify?.text).toContain(
			'https://acme.example/verify?token=tok-verify-123',
		);
		expect(resetMail?.text).toContain(
			'https://acme.example/reset?token=tok-reset-456',
		);
		for (const notice of [changed, enabled, disabled]) {
			expect(notice?.text).toContain('https://acme.example/account/security');
			expect(notice?.html).toContain('https://acme.example/account/security');
		}
		expect(welcome?.text).toContain('https://acme.example/start');
		expect(welcome?.html).toContain('https://acme.example/start');
		expect(welcome?.html).not.toContain(
			'https://acme.example/account/security',
		);
	});

	test('the new address is in the e-mail-changed e-mail', async () => {
		const options = baseOptions();
		await janusMail(options).emailChanged({
			name: 'Ada',
			formerEmail: 'ada@example.com',
			newEmail: 'ada@new.example',
		});
		expect(options.mailer.sent[0]?.text).toContain('ada@new.example');
	});
});
