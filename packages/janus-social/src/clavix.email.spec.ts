import { describe, expect, test } from 'bun:test';
import { clavixRig } from './clavix.fixtures';

const rig = clavixRig();

describe('clavixProvider: the e-mail', () => {
	test('a verified e-mail is the identity', async () => {
		expect(await rig.signIn()).toMatchObject({
			accountId: 'account-1',
			email: 'ada@example.test',
			emailVerified: true,
		});
	});

	test.each([
		[{ email_verified: false }],
		[{ email_verified: undefined }],
		[{ email_verified: 'yes' }],
	])(
		'an unverified e-mail (%o) is handed over as unverified, for the core to decide',
		async (claims) => {
			rig.idp.claims = claims;
			expect(await rig.signIn()).toMatchObject({
				email: 'ada@example.test',
				emailVerified: false,
			});
		},
	);

	test('no e-mail claim at all gives a null e-mail', async () => {
		rig.idp.claims = { email: undefined, email_verified: undefined };
		const identity = await rig.signIn();
		expect(identity.email).toBeNull();
		expect(identity.emailVerified).toBe(false);
	});
});
