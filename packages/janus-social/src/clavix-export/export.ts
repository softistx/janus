import { closeSync, fsyncSync, openSync, unlinkSync, writeSync } from 'node:fs';
import type { UserRecord, UserStore } from '@softistx/janus';

/**
 * The export of a janus `UserStore` as the JSON Lines that Clavix's
 * `users:import` reads, one object a line:
 *
 *     { "externalId", "id"?, "email", "emailVerified", "name"?, "passwordHash"? }
 *
 * - `id` is the janus user id when it is a UUID v7, kept by Clavix as the user
 *   id, so the `sub` of its tokens stays the one the application's records key
 *   on. Any other id is exported with `externalId` only: Clavix mints a `sub`
 *   and its `mapping.jsonl` re-keys the user. No user is dropped for its id.
 * - `passwordHash` is the stored hash, taken as is, only when it is one Clavix
 *   accepts: janus's scrypt, argon2id or argon2i (`Bun.password`'s default),
 *   or bcrypt, within the bounds Clavix checks. Any other hash is left out:
 *   that account signs in by code or link, or resets its password.
 * - A user holding an active second factor (a TOTP confirmed with a first code;
 *   an enrolment never confirmed does not count) is exported like the others
 *   and counted: Clavix cannot import a factor, so that user enrols again. The
 *   factor itself (secret, recovery codes) is never read into the output.
 * - A disabled account is left out: an import creates active users.
 *
 * The store is read in pages and each row is written as it comes, so memory
 * holds one page and the set of lowercased addresses (Clavix refuses a repeated
 * address), never the users.
 */

const SCRYPT_HASH =
	/^\$scrypt\$ln=(\d{1,2}),r=(\d{1,2}),p=(\d{1,2})\$[A-Za-z0-9+/=]{1,256}\$[A-Za-z0-9+/=]{1,256}$/;
const MAX_HASH_LENGTH = 512;
const ARGON2_HASH =
	/^\$(argon2id|argon2i)\$v=19\$m=(\d{1,6}),t=(\d{1,3}),p=(\d{1,3})\$[A-Za-z0-9+/]{8,128}\$[A-Za-z0-9+/]{16,256}$/;
const BCRYPT_HASH = /^\$2[aby]\$(\d{2})\$[./A-Za-z0-9]{53}$/;
// Clavix keeps an `id` only when it is a lowercase hyphenated UUID v7 (version nibble 7, variant 8-b).
const UUID_V7 =
	/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_EMAIL_LENGTH = 254;
const PAGE = 200;

/** The same bounds as Clavix's own check: `ln` 10-20, `r` 1-32, `p` 1-16, `2^ln * r * p <= 2^20`. */
export function isScryptHash(hash: string): boolean {
	if (hash.length > MAX_HASH_LENGTH) return false;
	const parsed = SCRYPT_HASH.exec(hash);
	if (parsed === null) return false;
	const ln = Number(parsed[1]);
	const r = Number(parsed[2]);
	const p = Number(parsed[3]);
	if (ln < 10 || ln > 20 || r < 1 || r > 32 || p < 1 || p > 16) return false;
	return 2 ** ln * r * p <= 2 ** 20;
}

/** argon2id or argon2i, v=19, `m` from `8 * p` to 65536 KiB, `t` 1-4, `p` 1-4: Clavix's bounds. */
export function isArgon2Hash(hash: string): boolean {
	if (hash.length > MAX_HASH_LENGTH) return false;
	const parsed = ARGON2_HASH.exec(hash);
	if (parsed === null) return false;
	const memory = Number(parsed[2]);
	const passes = Number(parsed[3]);
	const lanes = Number(parsed[4]);
	return (
		memory >= 8 * lanes &&
		memory <= 65536 &&
		passes >= 1 &&
		passes <= 4 &&
		lanes >= 1 &&
		lanes <= 4
	);
}

/** bcrypt `$2a$`, `$2b$` or `$2y$`, cost 4-11: Clavix's bounds. */
export function isBcryptHash(hash: string): boolean {
	if (hash.length > MAX_HASH_LENGTH) return false;
	const parsed = BCRYPT_HASH.exec(hash);
	if (parsed === null) return false;
	const cost = Number(parsed[1]);
	return cost >= 4 && cost <= 11;
}

/** A hash Clavix's `users:import` accepts: scrypt, argon2 or bcrypt, within its bounds. */
export function isImportableHash(hash: string): boolean {
	return isScryptHash(hash) || isArgon2Hash(hash) || isBcryptHash(hash);
}

export interface ClavixRow {
	externalId: string;
	id?: string;
	email: string;
	emailVerified: boolean;
	name?: string;
	passwordHash?: string;
}

/** Counts only: a report never holds an address, a name, an id or a hash. */
export interface ExportReport {
	exported: number;
	withPassword: number;
	withoutPassword: number;
	unverified: number;
	/** Accounts left out, by reason. */
	skipped: {
		disabled: number;
		noEmail: number;
		duplicateEmail: number;
	};
	/** Exported without a password because its hash is not one Clavix accepts (scrypt, argon2, bcrypt within bounds). */
	unsupportedHash: number;
	/** Exported with `externalId` only (the id is not a UUID v7): re-key from Clavix's mapping. */
	withoutKeptId: number;
	/** Exported users who held an active (confirmed) second factor: they enrol again in Clavix. */
	withSecondFactor: number;
}

export function emptyReport(): ExportReport {
	return {
		exported: 0,
		withPassword: 0,
		withoutPassword: 0,
		unverified: 0,
		skipped: { disabled: 0, noEmail: 0, duplicateEmail: 0 },
		unsupportedHash: 0,
		withoutKeptId: 0,
		withSecondFactor: 0,
	};
}

export function totalSkipped(report: ExportReport): number {
	const s = report.skipped;
	return s.disabled + s.noEmail + s.duplicateEmail;
}

export class ExportRefused extends Error {}

export interface RowOptions {
	/** The janus user type to export. Default `'user'`. */
	type?: string;
	/** The field of the user type holding the address. Default `'email'`. */
	emailField?: string;
	/** The field holding the display name. Default `'name'`. */
	nameField?: string;
	/** Called with the `externalId` of each exported user holding an active second factor. */
	onSecondFactor?: (externalId: string) => void;
}

function rowOf(
	record: UserRecord,
	options: Required<Omit<RowOptions, 'onSecondFactor'>> &
		Pick<RowOptions, 'onSecondFactor'>,
	seen: Set<string>,
	report: ExportReport,
): ClavixRow | null {
	if (!record.active) {
		report.skipped.disabled++;
		return null;
	}
	const fields = record.fields as Record<string, unknown>;
	const raw = fields[options.emailField];
	const email = typeof raw === 'string' ? raw.trim() : '';
	if (email === '' || email.length > MAX_EMAIL_LENGTH) {
		report.skipped.noEmail++;
		return null;
	}
	const key = email.toLowerCase();
	if (seen.has(key)) {
		report.skipped.duplicateEmail++;
		return null;
	}
	seen.add(key);
	const row: ClavixRow = {
		externalId: record.id,
		email,
		emailVerified: record.emailVerifiedAt !== null,
	};
	if (UUID_V7.test(record.id)) row.id = record.id;
	else report.withoutKeptId++;
	const name = fields[options.nameField];
	if (typeof name === 'string' && name.trim() !== '') {
		row.name = name.trim().slice(0, 200);
	}
	const hash = record.password?.hash;
	if (hash !== undefined && isImportableHash(hash)) {
		row.passwordHash = hash;
		report.withPassword++;
	} else {
		if (hash !== undefined) report.unsupportedHash++;
		report.withoutPassword++;
	}
	if (!row.emailVerified) report.unverified++;
	if (record.secondFactor != null && record.secondFactor.confirmedAt != null) {
		report.withSecondFactor++;
		options.onSecondFactor?.(record.id);
	}
	report.exported++;
	return row;
}

/** The rows of one user type, in id order, read in pages. Counts go into `report`. */
export async function* clavixRows(
	users: UserStore,
	report: ExportReport,
	options: RowOptions = {},
): AsyncGenerator<ClavixRow> {
	const resolved: Required<Omit<RowOptions, 'onSecondFactor'>> &
		Pick<RowOptions, 'onSecondFactor'> = {
		type: options.type ?? 'user',
		emailField: options.emailField ?? 'email',
		nameField: options.nameField ?? 'name',
		...(options.onSecondFactor !== undefined && {
			onSecondFactor: options.onSecondFactor,
		}),
	};
	const seen = new Set<string>();
	let after: string | null = null;
	do {
		const page = await users.listUsers({
			type: resolved.type,
			after,
			limit: PAGE,
		});
		for (const record of page.items) {
			const row = rowOf(record, resolved, seen, report);
			if (row !== null) yield row;
		}
		after = page.nextCursor;
	} while (after !== null);
}

/** `writeSync` may write fewer bytes than asked: loop on the returned count. */
export function writeAll(
	fd: number,
	text: string,
	write: (fd: number, buffer: Buffer, offset: number) => number = (f, b, o) =>
		writeSync(f, b, o),
): void {
	const buffer = Buffer.from(text);
	let offset = 0;
	while (offset < buffer.length) offset += write(fd, buffer, offset);
}

/**
 * Writes the JSONL to `path`, created with mode 0600 and never over an existing
 * file (`wx`). A run that fails leaves no partial file behind.
 */
export async function exportForClavix(
	options: Omit<RowOptions, 'onSecondFactor'> & {
		users: UserStore;
		path: string;
		/** Also writes the `externalId` of each user with an active second factor, one a line (same mode, never over a file). */
		mfaReportPath?: string;
	},
): Promise<ExportReport> {
	const report = emptyReport();
	const fd = createFile(options.path, 'the output file');
	let mfaFd: number | undefined;
	if (options.mfaReportPath !== undefined) {
		try {
			mfaFd = createFile(options.mfaReportPath, 'the MFA report file');
		} catch (error) {
			closeSync(fd);
			removeQuietly(options.path);
			throw error;
		}
	}
	try {
		const rowOptions: RowOptions = { ...options };
		if (mfaFd !== undefined) {
			const target = mfaFd;
			rowOptions.onSecondFactor = (id) => writeAll(target, `${id}\n`);
		}
		for await (const row of clavixRows(options.users, report, rowOptions)) {
			writeAll(fd, `${JSON.stringify(row)}\n`);
		}
		fsyncSync(fd);
		if (mfaFd !== undefined) fsyncSync(mfaFd);
	} catch (error) {
		closeSync(fd);
		removeQuietly(options.path);
		if (mfaFd !== undefined) {
			closeSync(mfaFd);
			if (options.mfaReportPath !== undefined)
				removeQuietly(options.mfaReportPath);
		}
		throw error;
	}
	closeSync(fd);
	if (mfaFd !== undefined) closeSync(mfaFd);
	return report;
}

function createFile(path: string, what: string): number {
	try {
		return openSync(path, 'wx', 0o600);
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		throw new ExportRefused(
			code === 'EEXIST'
				? `${what} already exists: not overwritten`
				: `${what} cannot be created (${code ?? 'error'})`,
		);
	}
}

function removeQuietly(path: string): void {
	try {
		unlinkSync(path);
	} catch {
		// The original error is the one to report.
	}
}
