import { afterEach, beforeEach, expect, setSystemTime, test } from 'bun:test';
import {
	baseClaims,
	connect,
	defaults,
	NOW,
	redeemOn,
	refusal,
} from './id-token.fixtures';
import { JWKS } from './server.fixtures';

beforeEach(() => setSystemTime(new Date(NOW * 1000)));
afterEach(() => setSystemTime());

const b64 = (value: unknown) =>
	Buffer.from(JSON.stringify(value)).toString('base64url');

test('a connection exchange fetches the key set: the signature step always runs', async () => {
	const { connection, calls } = await connect(defaults());
	await redeemOn(connection);
	expect(calls).toContain(JWKS);
});

test('a forged token (right claims, no valid signature) is refused with the idToken steps', async () => {
	const forged = [
		b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' }),
		b64(baseClaims()),
		'AAAA',
	].join('.');
	const { connection, calls } = await connect({
		...defaults(),
		idToken: forged,
	});
	expect(await refusal(redeemOn(connection))).toBe('OAUTH_INVALID_RESPONSE');
	expect(calls).toContain(JWKS);
});
