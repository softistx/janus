import { describe, expect, it } from 'bun:test';
import { parseSealingKeys } from './parse-sealing-keys';
import { resolveSealer } from './sealing';

const key = (fill: number) => Buffer.alloc(32, fill).toString('base64');

describe('parseSealingKeys', () => {
	it('reads id:key pairs in order: the first seals', () => {
		const keys = parseSealingKeys(`new:${key(2)},old:${key(1)}`);
		expect(keys).toEqual([
			{ id: 'new', key: key(2) },
			{ id: 'old', key: key(1) },
		]);
		expect(resolveSealer(keys, 'test').sealWith).toBe('new');
	});

	it('trims blanks and skips empty entries', () => {
		expect(parseSealingKeys(` a:${key(1)} , ,b:${key(2)},`)).toHaveLength(2);
	});

	it('takes base64url keys', () => {
		const url = Buffer.alloc(32, 255).toString('base64url');
		expect(parseSealingKeys(`k:${url}`)).toEqual([{ id: 'k', key: url }]);
	});

	it('refuses an empty list', () => {
		expect(() => parseSealingKeys('')).toThrow(/at least one/);
		expect(() => parseSealingKeys(' , ')).toThrow(/at least one/);
	});

	it('refuses an entry with no id or no colon', () => {
		expect(() => parseSealingKeys(key(1))).toThrow(/id:key/);
		expect(() => parseSealingKeys(`:${key(1)}`)).toThrow(/id:key/);
		expect(() => parseSealingKeys('bad id:x')).toThrow(/id of letters/);
	});

	it('refuses a duplicate id', () => {
		expect(() => parseSealingKeys(`a:${key(1)},a:${key(2)}`)).toThrow(
			/two keys have the id "a"/,
		);
	});

	it('refuses a key that is not 32 bytes, without echoing it', () => {
		const short = Buffer.alloc(16, 7).toString('base64');
		let message = '';
		try {
			parseSealingKeys(`a:${short}`);
		} catch (error) {
			message = (error as Error).message;
		}
		expect(message).toMatch(/32 bytes/);
		expect(message).not.toContain(short);
	});

	it('refuses a named development key, whatever its bytes', () => {
		const list = `dev:${key(1)},prod:${key(2)}`;
		expect(parseSealingKeys(list)).toHaveLength(2);
		expect(() => parseSealingKeys(list, { refuse: ['dev'] })).toThrow(
			/"dev" is refused/,
		);
		expect(
			parseSealingKeys(`prod:${key(2)}`, { refuse: ['dev'] }),
		).toHaveLength(1);
	});

	it('names the option in its refusals when asked', () => {
		expect(() => parseSealingKeys('', { where: 'TOTP_KEYS' })).toThrow(
			/^TOTP_KEYS:/,
		);
	});

	it('refuses a non-string', () => {
		expect(() => parseSealingKeys(undefined as unknown as string)).toThrow(
			/expected a string/,
		);
	});
});
