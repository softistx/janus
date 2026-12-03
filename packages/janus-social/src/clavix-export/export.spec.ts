import { afterEach, describe, expect, test } from 'bun:test';
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { UserRecord, UserStore } from '@softistx/janus';
import { parseArguments, run } from './cli';
import {
	clavixRows,
	ExportRefused,
	emptyReport,
	exportForClavix,
	isArgon2Hash,
	isBcryptHash,
	isScryptHash,
	writeAll,
} from './export';

const ARGON2 =
	'$argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHRzb21l$aGFzaGhhc2hoYXNoaGFzaGhhc2g';
const BCRYPT = `$2b$10$${'a'.repeat(53)}`;
const HASH = '$scrypt$ln=14,r=8,p=1$c2FsdHNhbHQ$aGFzaGhhc2hoYXNo';
const ID = (n: number) =>
	`01900000-0000-7000-8000-${String(n).padStart(12, '0')}`;

function record(
	n: number,
	over: Partial<Record<string, unknown>> = {},
): UserRecord {
	return {
		id: ID(n),
		type: 'user',
		schemaVersion: '1',
		active: true,
		fields: { email: `u${n}@example.com`, name: `User ${n}` },
		logins: [`u${n}@example.com`],
		password: { hash: HASH },
		secondFactor: null,
		avatar: null,
		emailVerifiedAt: new Date(0),
		version: 0,
		createdAt: new Date(0),
		updatedAt: new Date(0),
		...over,
	} as unknown as UserRecord;
}

// A fake store that honours `type`, `after` and `limit`, with a page cap.
function store(
	records: UserRecord[],
	pageSize = 200,
): UserStore & { calls: number } {
	const fake = {
		calls: 0,
		async listUsers(req: {
			type: string;
			after: string | null;
			limit: number;
		}) {
			fake.calls++;
			const rest = records
				.filter(
					(r) =>
						r.type === req.type && (req.after === null || r.id > req.after),
				)
				.sort((a, b) => (a.id < b.id ? -1 : 1));
			const items = rest.slice(0, Math.min(req.limit, pageSize));
			return {
				items,
				nextCursor:
					rest.length > items.length ? (items.at(-1)?.id ?? null) : null,
			};
		},
	};
	return fake as unknown as UserStore & { calls: number };
}

const dirs: string[] = [];
function tmp(): string {
	const dir = mkdtempSync(join(tmpdir(), 'clavix-export-'));
	dirs.push(dir);
	return join(dir, 'users.jsonl');
}
afterEach(() => {
	for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function setup(users: UserStore) {
	const out: string[] = [];
	const err: string[] = [];
	const closed = { n: 0 };
	return {
		out,
		err,
		closed,
		deps: {
			open: async () => ({
				users,
				close: async () => {
					closed.n++;
				},
			}),
			stdout: (l: string) => void out.push(l),
			stderr: (l: string) => void err.push(l),
		},
	};
}

async function collect(users: UserStore) {
	const report = emptyReport();
	const rows = [];
	for await (const row of clavixRows(users, report)) rows.push(row);
	return { rows, report };
}

describe('isScryptHash', () => {
	test('accepts janus scrypt hashes within Clavix bounds', () => {
		expect(isScryptHash(HASH)).toBe(true);
	});
	test('refuses other schemes and out-of-bounds costs', () => {
		expect(isScryptHash('$argon2id$v=19$m=1,t=1,p=1$a$b')).toBe(false);
		expect(isScryptHash('$scrypt$ln=9,r=8,p=1$YQ$Yg')).toBe(false);
		expect(isScryptHash('$scrypt$ln=20,r=8,p=1$YQ$Yg')).toBe(false);
		expect(isScryptHash(`$scrypt$ln=14,r=8,p=1$${'a'.repeat(600)}$Yg`)).toBe(
			false,
		);
	});
});

describe('isArgon2Hash and isBcryptHash', () => {
	test('accept hashes within Clavix bounds', () => {
		expect(isArgon2Hash(ARGON2)).toBe(true);
		expect(isArgon2Hash(ARGON2.replace('$argon2id$', '$argon2i$'))).toBe(true);
		expect(isBcryptHash(BCRYPT)).toBe(true);
		expect(isBcryptHash(`$2y$04$${'a'.repeat(53)}`)).toBe(true);
	});
	test('refuse out-of-bounds parameters', () => {
		expect(isArgon2Hash(ARGON2.replace('m=65536', 'm=131072'))).toBe(false);
		expect(isArgon2Hash(ARGON2.replace('t=2', 't=5'))).toBe(false);
		expect(isArgon2Hash(ARGON2.replace('p=1', 'p=5'))).toBe(false);
		expect(isArgon2Hash(ARGON2.replace('m=65536,t=2,p=1', 'm=7,t=2,p=1'))).toBe(
			false,
		);
		expect(isArgon2Hash(ARGON2.replace('v=19', 'v=16'))).toBe(false);
		expect(isBcryptHash(`$2b$12$${'a'.repeat(53)}`)).toBe(false);
		expect(isBcryptHash(`$2b$03$${'a'.repeat(53)}`)).toBe(false);
		expect(isBcryptHash(`$2x$10$${'a'.repeat(53)}`)).toBe(false);
	});
});

describe('clavixRows', () => {
	test('maps a user: id kept, verified flag, name, hash', async () => {
		const { rows, report } = await collect(store([record(1)]));
		expect(rows).toEqual([
			{
				externalId: ID(1),
				id: ID(1),
				email: 'u1@example.com',
				emailVerified: true,
				name: 'User 1',
				passwordHash: HASH,
			},
		]);
		expect(report.exported).toBe(1);
		expect(report.withPassword).toBe(1);
	});

	test('walks every page', async () => {
		const users = store(
			[1, 2, 3, 4, 5].map((n) => record(n)),
			2,
		);
		const { rows } = await collect(users);
		expect(rows.map((r) => r.id)).toEqual([1, 2, 3, 4, 5].map(ID));
		expect(users.calls).toBe(3);
	});

	test('exports an unverified, passwordless user without a blank name', async () => {
		const { rows, report } = await collect(
			store([
				record(1, {
					emailVerifiedAt: null,
					password: null,
					fields: { email: 'a@b.co', name: '  ' },
				}),
			]),
		);
		expect(rows[0]).toEqual({
			externalId: ID(1),
			id: ID(1),
			email: 'a@b.co',
			emailVerified: false,
		});
		expect(report).toMatchObject({
			unverified: 1,
			withoutPassword: 1,
			withPassword: 0,
		});
	});

	test('an unknown-scheme hash is exported without a password and counted', async () => {
		const { rows, report } = await collect(
			store([record(1, { password: { hash: '$2b$10$abc' } })]),
		);
		expect(rows[0]?.passwordHash).toBeUndefined();
		expect(report.unsupportedHash).toBe(1);
		expect(report.withoutPassword).toBe(1);
	});

	test('an argon2id and a bcrypt hash are exported as they are', async () => {
		const { rows, report } = await collect(
			store([
				record(1, { password: { hash: ARGON2 } }),
				record(2, { password: { hash: BCRYPT } }),
			]),
		);
		expect(rows.map((r) => r.passwordHash)).toEqual([ARGON2, BCRYPT]);
		expect(report.withPassword).toBe(2);
		expect(report.unsupportedHash).toBe(0);
	});

	test('an out-of-bounds argon2 and a bcrypt cost 12 are dropped and counted', async () => {
		const { rows, report } = await collect(
			store([
				record(1, {
					password: { hash: ARGON2.replace('m=65536', 'm=131072') },
				}),
				record(2, { password: { hash: `$2b$12$${'a'.repeat(53)}` } }),
			]),
		);
		expect(rows.map((r) => r.passwordHash)).toEqual([undefined, undefined]);
		expect(report.unsupportedHash).toBe(2);
		expect(report.withoutPassword).toBe(2);
	});

	test('skips with a reason: disabled, no or invalid e-mail, duplicate (any case)', async () => {
		const { rows, report } = await collect(
			store([
				record(1),
				record(2, { active: false }),
				record(3, { fields: { name: 'x' } }),
				record(4, { fields: { email: `${'a'.repeat(250)}@x.io` } }),
				record(5, { fields: { email: 'U1@EXAMPLE.com' } }),
			]),
		);
		expect(rows.map((r) => r.id)).toEqual([ID(1)]);
		expect(report.skipped).toEqual({
			disabled: 1,
			noEmail: 2,
			duplicateEmail: 1,
		});
	});

	test('an id that is not a UUID v7 is exported by externalId only, never skipped', async () => {
		const v4 = '3f2b8c1e-4d5a-4b6c-9d7e-0123456789ab';
		const upper = '01900000-0000-7000-8000-00000000000a'.toUpperCase();
		const { rows, report } = await collect(
			store([
				record(1),
				record(2, { id: v4 }),
				record(3, { id: 'legacy-17' }),
				record(4, { id: upper }),
				record(5, { id: '01900000-0000-7000-c000-000000000005' }),
			]),
		);
		expect(rows).toHaveLength(5);
		const byExternal = new Map(rows.map((r) => [r.externalId, r]));
		expect(byExternal.get(ID(1))?.id).toBe(ID(1));
		for (const id of [
			v4,
			'legacy-17',
			upper,
			'01900000-0000-7000-c000-000000000005',
		]) {
			expect(byExternal.get(id)).toBeDefined();
			expect([id, byExternal.get(id)?.id]).toEqual([id, undefined]);
		}
		expect(report.withoutKeptId).toBe(4);
		expect(report.exported).toBe(5);
	});

	test('an address of exactly 254 characters is exported', async () => {
		const email = `${'a'.repeat(243)}@example.io`;
		expect(email).toHaveLength(254);
		const { rows } = await collect(store([record(1, { fields: { email } })]));
		expect(rows[0]?.email).toBe(email);
	});

	test('the e-mail is trimmed', async () => {
		const { rows } = await collect(
			store([record(1, { fields: { email: '  a@b.co ' } })]),
		);
		expect(rows[0]?.email).toBe('a@b.co');
	});

	test('the first of a duplicate pair, in id order, wins', async () => {
		const { rows } = await collect(
			store([
				record(2, { fields: { email: 'Same@x.io' } }),
				record(1, { fields: { email: 'same@x.io' } }),
			]),
		);
		expect(rows.map((r) => r.id)).toEqual([ID(1)]);
	});
});

describe('exportForClavix', () => {
	test('writes one JSON line a user, mode 0600', async () => {
		const path = tmp();
		const report = await exportForClavix({
			users: store([record(1), record(2)]),
			path,
		});
		const lines = readFileSync(path, 'utf8').trimEnd().split('\n');
		expect(lines).toHaveLength(2);
		expect(JSON.parse(lines[1] as string).email).toBe('u2@example.com');
		expect(statSync(path).mode & 0o777).toBe(0o600);
		expect(report.exported).toBe(2);
	});

	test('never overwrites an existing file', async () => {
		const path = tmp();
		writeFileSync(path, 'keep');
		await expect(
			exportForClavix({ users: store([record(1)]), path }),
		).rejects.toBeInstanceOf(ExportRefused);
		expect(readFileSync(path, 'utf8')).toBe('keep');
	});

	test('a failing store leaves no partial file', async () => {
		const path = tmp();
		const broken = {
			async listUsers() {
				throw new Error('boom');
			},
		} as unknown as UserStore;
		await expect(exportForClavix({ users: broken, path })).rejects.toThrow(
			'boom',
		);
		expect(existsSync(path)).toBe(false);
	});

	test('honours the type and field options', async () => {
		const path = tmp();
		const users = store([
			record(1, { type: 'member', fields: { mail: 'm@x.io', fullName: 'Mo' } }),
		]);
		const report = await exportForClavix({
			users,
			path,
			type: 'member',
			emailField: 'mail',
			nameField: 'fullName',
		});
		expect(JSON.parse(readFileSync(path, 'utf8')).name).toBe('Mo');
		expect(report.exported).toBe(1);
	});
});

describe('writeAll', () => {
	test('loops on short writes', () => {
		const chunks: string[] = [];
		writeAll(1, 'abcdef', (_fd, buffer, offset) => {
			chunks.push(buffer.subarray(offset, offset + 2).toString());
			return 2;
		});
		expect(chunks.join('')).toBe('abcdef');
	});
});

describe('parseArguments', () => {
	test('reads the path and the options', () => {
		expect(
			parseArguments(['--type', 'member', '--partition', 'p', 'out.jsonl']),
		).toEqual({
			mongoEnv: 'MONGO_URL',
			type: 'member',
			partition: 'p',
			path: 'out.jsonl',
		});
	});
	test('refuses bad arguments', () => {
		expect(parseArguments([])).toBeNull();
		expect(parseArguments(['a', 'b'])).toBeNull();
		expect(parseArguments(['--nope', 'a'])).toBeNull();
		expect(parseArguments(['--type'])).toBeNull();
		expect(parseArguments(['--type', '--x', 'a'])).toBeNull();
	});
	test('help', () => {
		expect(parseArguments(['-h'])).toBe('help');
	});
});

describe('run', () => {
	test('exits 2 with the usage on bad arguments', async () => {
		const d = setup(store([]));
		expect(await run([], d.deps)).toBe(2);
		expect(d.err[0]).toContain('usage: clavix-export');
	});

	test('prints counts only, never an address, id or hash, and closes', async () => {
		const d = setup(store([record(1), record(2, { active: false })]));
		expect(await run([tmp()], d.deps)).toBe(0);
		const text = d.out.join('\n') + d.err.join('\n');
		expect(text).toContain('1 exported');
		expect(text).toContain('1 disabled');
		expect(text).toContain('0 without kept id');
		expect(text).not.toContain('example.com');
		expect(text).not.toContain('$scrypt');
		expect(text).not.toContain(ID(1));
		expect(d.closed.n).toBe(1);
	});

	test('a failure says "failed" and nothing from the error', async () => {
		const d = setup({
			async listUsers() {
				throw new Error('mongodb://user:secret@host');
			},
		} as unknown as UserStore);
		expect(await run([tmp()], d.deps)).toBe(1);
		expect(d.err.join()).toBe('clavix-export: failed');
		expect(d.closed.n).toBe(1);
	});

	test('a refusal states its reason', async () => {
		const path = tmp();
		writeFileSync(path, 'x');
		const d = setup(store([]));
		expect(await run([path], d.deps)).toBe(1);
		expect(d.err.join()).toContain('already exists');
	});
});

describe('second factor', () => {
	const Secret = 'JBSWY3DPEHPK3PXP-secret';
	const factor = (confirmedAt: Date | null) => ({
		method: 'totp',
		secret: Secret,
		confirmedAt,
		lastStep: null,
		recoveryCodes: ['recovery-code-hash'],
	});

	test('counts only active factors and lists only their externalIds', async () => {
		const users = store([
			record(1, { secondFactor: factor(new Date(0)) }),
			record(2),
			record(3, { secondFactor: factor(null) }),
		]);
		const d = setup(users);
		const path = tmp();
		const mfa = tmp();
		expect(await run([path, '--mfa-report', mfa], d.deps)).toBe(0);
		const text = d.out.join('\n') + d.err.join('\n');
		expect(text).toContain(
			'1 with a second factor (they enrol again in Clavix; require it on the tenant first)',
		);
		expect(readFileSync(mfa, 'utf8')).toBe(`${ID(1)}\n`);
		expect(statSync(mfa).mode & 0o777).toBe(0o600);
		for (const out of [
			text,
			readFileSync(mfa, 'utf8'),
			readFileSync(path, 'utf8'),
		]) {
			expect(out).not.toContain(Secret);
			expect(out).not.toContain('recovery-code-hash');
		}
	});

	test('without --mfa-report no report file is written and the count is still printed', async () => {
		const d = setup(store([record(1, { secondFactor: factor(new Date(0)) })]));
		expect(await run([tmp()], d.deps)).toBe(0);
		expect(d.out.join()).toContain('1 with a second factor');
	});

	test('a disabled user with a factor is not counted', async () => {
		const { report } = await collect(
			store([record(1, { active: false, secondFactor: factor(new Date(0)) })]),
		);
		expect(report.withSecondFactor).toBe(0);
	});

	test('an existing report file is not overwritten and the export leaves nothing', async () => {
		const path = tmp();
		const mfa = tmp();
		writeFileSync(mfa, 'x');
		await expect(
			exportForClavix({ users: store([record(1)]), path, mfaReportPath: mfa }),
		).rejects.toThrow('already exists');
		expect(existsSync(path)).toBe(false);
		expect(readFileSync(mfa, 'utf8')).toBe('x');
	});
});
