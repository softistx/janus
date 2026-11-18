import {
	afterEach,
	beforeEach,
	describe,
	expect,
	setSystemTime,
	test,
} from 'bun:test';
import { rejection } from '../../test/oidc-server';
import {
	defaults,
	exchange,
	NOW,
	type Rig,
	refusal,
} from './id-token.fixtures';

beforeEach(() => setSystemTime(new Date(NOW * 1000)));
afterEach(() => setSystemTime());

const rig = (claims: Record<string, unknown>): Rig => ({
	...defaults(),
	claims,
});
const unmet = async (claims: Record<string, unknown>, stepUp: object) =>
	expect(await rejection(exchange(rig(claims), { stepUp }))).toMatchObject({
		code: 'SOCIAL_STEP_UP_UNMET',
	});

describe('a connection with a fixed step-up', () => {
	const fixed = { acrValues: ['urn:mfa', 'urn:hwk'], maxAge: 300 };

	test('an ID token that proves both is accepted', async () => {
		const claims = { acr: 'urn:hwk', auth_time: NOW - 100 };
		expect(
			(await exchange(rig(claims), { stepUp: fixed })).claims?.['acr'],
		).toBe('urn:hwk');
	});

	test('a missing, unlisted or malformed acr is unmet', async () => {
		await unmet({ auth_time: NOW }, fixed);
		await unmet({ acr: 'urn:pwd', auth_time: NOW }, fixed);
		await unmet({ acr: ['urn:mfa'], auth_time: NOW }, fixed);
	});

	test('an auth_time that is missing, stale (beyond maxAge plus 60 s) or ahead of the clock is unmet', async () => {
		await unmet({ acr: 'urn:mfa' }, fixed);
		await unmet({ acr: 'urn:mfa', auth_time: NOW - 361 }, fixed);
		await unmet({ acr: 'urn:mfa', auth_time: NOW + 61 }, fixed);
		// oauth4webapi refuses a non-number auth_time before the step-up is looked at
		expect(
			await refusal(
				exchange(rig({ acr: 'urn:mfa', auth_time: 'now' }), { stepUp: fixed }),
			),
		).toBe('OAUTH_INVALID_RESPONSE');
		expect(
			(
				await exchange(rig({ acr: 'urn:mfa', auth_time: NOW - 360 }), {
					stepUp: fixed,
				})
			).claims?.sub,
		).toBe('account-1');
	});

	test('a connection with no step-up asks nothing of the token', async () => {
		expect((await exchange(rig({}), {})).claims?.sub).toBe('account-1');
	});
});
