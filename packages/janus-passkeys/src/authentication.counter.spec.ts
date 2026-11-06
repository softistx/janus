import { describe, expect, test } from 'bun:test';
import { challenge, credentialOf, rp, verifier } from '../test/fixtures';

async function assertWith(stored: number, received: number) {
	const { authenticator, credential } = await credentialOf(stored);
	const response = await authenticator.assert({ challenge, counter: received });
	return verifier.verifyAuthentication({
		rp,
		response,
		expectedChallenge: challenge,
		credential,
	});
}

describe('the counter rule', () => {
	test('0 on both sides is accepted', async () => {
		expect(await assertWith(0, 0)).toMatchObject({ ok: true, counter: 0 });
	});

	test('a stored 0 accepts any new counter', async () => {
		expect(await assertWith(0, 7)).toMatchObject({ ok: true, counter: 7 });
	});

	test('a new 0 after a counted history is accepted, but answers the stored counter so it never goes down', async () => {
		expect(await assertWith(9, 0)).toMatchObject({ ok: true, counter: 9 });
	});

	test('a counter above the stored one is accepted and is the new one', async () => {
		expect(await assertWith(9, 10)).toMatchObject({ ok: true, counter: 10 });
	});

	for (const [stored, received] of [
		[9, 3],
		[9, 9],
	] as const) {
		test(`stored ${stored}, received ${received}: counterRegression`, async () => {
			expect(await assertWith(stored, received)).toEqual({
				ok: false,
				reason: 'counterRegression',
			});
		});
	}
});
