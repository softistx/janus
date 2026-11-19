import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import {
	type InvitationRecord,
	mintId,
	type PasskeyRecord,
	StoreConflict,
	type UserRecord,
} from '@softistx/janus';
import { startMongo, type TestServer } from '../test/server';
import {
	createMongoInvitations,
	createMongoStores,
	syncMongoInvitations,
	syncMongoInvitationsPartitioned,
	syncMongoStores,
	syncMongoStoresPartitioned,
} from './index';

let server: TestServer;
let opened = 0;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

// Stopping the replica set waits on mongod, which a loaded machine slows past 5 s.
afterAll(async () => {
	await server.stop();
}, 120_000);

const at = new Date('2026-11-10T12:00:00.000Z');
const later = new Date('2099-01-01T00:00:00.000Z');

async function fresh() {
	opened += 1;
	const db = server.client.db(`janusPartitions${opened}`);
	await syncMongoStoresPartitioned(db);
	await syncMongoInvitationsPartitioned(db);
	return db;
}

function userOf(email: string, id: string = mintId()): UserRecord {
	return {
		id,
		type: 'user',
		schemaVersion: '1',
		active: true,
		fields: { email },
		logins: [email],
		password: null,
		secondFactor: null,
		avatar: null,
		emailVerifiedAt: null,
		version: 0,
		createdAt: at,
		updatedAt: at,
	};
}

function passkeyOf(userId: string, credentialId = 'cred-1'): PasskeyRecord {
	return {
		credentialId,
		userId: userId as PasskeyRecord['userId'],
		publicKey: 'pk',
		counter: 0,
		transports: ['usb'],
		aaguid: '00000000-0000-0000-0000-000000000000',
		backupEligible: false,
		backedUp: false,
		name: 'key',
		createdAt: at,
		lastUsedAt: null,
	};
}

function invitationOf(id: string, codeHash: string): InvitationRecord {
	return {
		id,
		scope: 'org',
		email: 'new@example.test',
		name: 'New',
		role: 'member',
		locale: null,
		ref: null,
		type: null,
		codeHash,
		invitedBy: null,
		status: 'pending',
		version: 0,
		createdAt: at,
		updatedAt: at,
		expiresAt: later,
		acceptedBy: null,
		acceptedAt: null,
		revokedAt: null,
		revokedBy: null,
		resentBy: null,
	};
}

describe('createMongoStores(db, { partition })', () => {
	it('holds the same e-mail as two users in two partitions, each found only from its own', async () => {
		const db = await fresh();
		const a = createMongoStores(db, { partition: 'a' });
		const b = createMongoStores(db, { partition: 'b' });

		const inA = await a.users.insertUser(userOf('ada@example.test'));
		const inB = await b.users.insertUser(userOf('ada@example.test'));
		expect(inA.id).not.toBe(inB.id);

		expect(
			(await a.users.findUserByLogin('user', 'ada@example.test'))?.id,
		).toBe(inA.id);
		expect(
			(await b.users.findUserByLogin('user', 'ada@example.test'))?.id,
		).toBe(inB.id);
		expect(await a.users.findUser(inB.id)).toBeNull();
		expect(await b.users.findUser(inA.id)).toBeNull();
		expect(
			(await a.users.findUsers?.([inA.id, inB.id]))?.map((u) => u.id),
		).toEqual([inA.id]);
		expect(
			(
				await a.users.listUsers({ type: 'user', after: null, limit: 10 })
			).items.map((u) => u.id),
		).toEqual([inA.id]);
	});

	it('still refuses a second user with a login inside one partition', async () => {
		const db = await fresh();
		const a = createMongoStores(db, { partition: 'a' });
		await a.users.insertUser(userOf('ada@example.test'));
		await expect(
			a.users.insertUser(userOf('ada@example.test')),
		).rejects.toBeInstanceOf(StoreConflict);
	});

	it('cannot update or delete a user of another partition', async () => {
		const db = await fresh();
		const a = createMongoStores(db, { partition: 'a' });
		const b = createMongoStores(db, { partition: 'b' });
		const inA = await a.users.insertUser(userOf('ada@example.test'));

		await expect(
			b.users.updateUser(inA.id, { updatedAt: later }, 0),
		).rejects.toMatchObject({ code: 'NOT_FOUND' });
		expect(await b.users.deleteUser(inA.id)).toBe(false);
		expect(await a.users.findUser(inA.id)).not.toBeNull();
		expect(
			(await a.users.updateUser(inA.id, { updatedAt: later }, 0)).version,
		).toBe(1);
	});

	it('pages a partition by cursor without leaking the other partition', async () => {
		const db = await fresh();
		const a = createMongoStores(db, { partition: 'a' });
		const b = createMongoStores(db, { partition: 'b' });
		const ids: string[] = [];
		for (const n of [1, 2, 3]) {
			ids.push((await a.users.insertUser(userOf(`a${n}@example.test`))).id);
			await b.users.insertUser(userOf(`b${n}@example.test`));
		}
		const first = await a.users.listUsers({
			type: 'user',
			after: null,
			limit: 2,
		});
		expect(first.items.map((u) => u.id)).toEqual(ids.slice(0, 2));
		const second = await a.users.listUsers({
			type: 'user',
			after: first.nextCursor,
			limit: 2,
		});
		expect(second.items.map((u) => u.id)).toEqual(ids.slice(2));
		expect(second.nextCursor).toBeNull();
	});

	it('scopes sessions: the same token hash in two partitions, a revoke stays inside one', async () => {
		const db = await fresh();
		const a = createMongoStores(db, { partition: 'a' });
		const b = createMongoStores(db, { partition: 'b' });
		const userId = mintId();
		const session = (id: string) => ({
			id,
			tokenHash: 'same-hash',
			userId,
			authenticatedAt: at,
			expiresAt: later,
			revokedAt: null,
			createdAt: at,
		});
		await a.sessions.insertSession(session('s-a'));
		expect(await b.sessions.findSessionByTokenHash('same-hash')).toBeNull();
		await b.sessions.insertSession(session('s-b'));

		expect((await a.sessions.findSessionByTokenHash('same-hash'))?.id).toBe(
			's-a',
		);
		expect((await b.sessions.findSessionByTokenHash('same-hash'))?.id).toBe(
			's-b',
		);
		expect(await b.sessions.revokeSession('s-a', later)).toBe(false);
		expect(await b.sessions.revokeUserSessions(userId, later)).toBe(1);
		expect(
			(await a.sessions.findSessionByTokenHash('same-hash'))?.revokedAt,
		).toBeNull();
		expect(await b.sessions.deleteUserSessions(userId)).toBe(1);
		expect(await a.sessions.deleteUserSessions(userId)).toBe(1);
	});

	it('scopes tokens: a hash spent in one partition is unspent in the other', async () => {
		const db = await fresh();
		const a = createMongoStores(db, { partition: 'a' });
		const b = createMongoStores(db, { partition: 'b' });
		const userId = mintId();
		const token = {
			tokenHash: 'th',
			kind: 'resetPassword' as const,
			userId,
			address: 'ada@example.test',
			codeHash: null,
			attempts: 0,
			expiresAt: later,
			spentAt: null,
			createdAt: at,
		};
		await a.tokens.insertToken(token);
		expect(await b.tokens.consumeToken('th', 'resetPassword', at)).toBeNull();
		await b.tokens.insertToken(token);

		expect(
			(await a.tokens.consumeToken('th', 'resetPassword', at))?.spentAt,
		).toBeNull();
		expect((await b.tokens.countAttempt('th', 'resetPassword'))?.attempts).toBe(
			1,
		);
		expect(
			(await a.tokens.countAttempt('th', 'resetPassword'))?.spentAt,
		).not.toBeNull();
		expect(await b.tokens.spendUserTokens(userId, 'resetPassword', at)).toBe(1);
		expect(await a.tokens.deleteUserTokens(userId)).toBe(1);
		expect(await b.tokens.deleteUserTokens(userId)).toBe(1);
	});

	it('scopes passkeys: a credential id of A is not found from B, and each partition holds it once', async () => {
		const db = await fresh();
		const a = createMongoStores(db, { partition: 'a' });
		const b = createMongoStores(db, { partition: 'b' });
		const userId = mintId();
		await a.passkeys?.insertPasskey(passkeyOf(userId));

		expect(await b.passkeys?.findPasskey('cred-1')).toBeNull();
		expect(await b.passkeys?.listUserPasskeys(userId)).toEqual([]);
		const stored = await b.passkeys?.insertPasskey(passkeyOf(userId, 'cred-1'));
		expect(stored?.credentialId).toBe('cred-1');
		expect(await b.passkeys?.deletePasskey(userId, 'cred-1')).toBe(true);
		expect(await a.passkeys?.findPasskey('cred-1')).not.toBeNull();

		// Inside one partition the credential is registered once: the holder is answered.
		const other = mintId();
		const holder = await a.passkeys?.insertPasskey(passkeyOf(other));
		expect(holder?.userId).toBe(userId);
		expect(await a.passkeys?.renamePasskey(userId, 'cred-1', 'renamed')).toBe(
			true,
		);
		expect(await a.passkeys?.deleteUserPasskeys(userId)).toBe(1);
	});

	it('refuses every write and read on another partition: sessions, tokens, passkeys, social links', async () => {
		const db = await fresh();
		const a = createMongoStores(db, { partition: 'a' });
		const b = createMongoStores(db, { partition: 'b' });
		const userId = mintId();
		await a.sessions.insertSession({
			id: 's1',
			tokenHash: 'h',
			userId,
			authenticatedAt: at,
			expiresAt: later,
			revokedAt: null,
			createdAt: at,
		});
		expect(await b.sessions.extendSession('s1', later)).toBeNull();
		expect(await b.sessions.reauthenticateSession('s1', later)).toBeNull();
		expect(await b.sessions.revokeSession('s1', later)).toBe(false);

		await a.tokens.insertToken({
			tokenHash: 't',
			kind: 'resetPassword',
			userId,
			address: 'x',
			codeHash: null,
			attempts: 0,
			expiresAt: later,
			spentAt: null,
			createdAt: at,
		});
		expect(await b.tokens.consumeToken('t', 'resetPassword', at)).toBeNull();
		expect(await b.tokens.countAttempt('t', 'resetPassword')).toBeNull();

		await a.passkeys?.insertPasskey(passkeyOf(userId));
		expect(
			await b.passkeys?.recordPasskeyUse(
				userId,
				'cred-1',
				{ counter: 1, backedUp: false, lastUsedAt: at },
				0,
			),
		).toBeNull();
		expect(await b.passkeys?.renamePasskey(userId, 'cred-1', 'x')).toBe(false);
		expect(await b.passkeys?.deletePasskey(userId, 'cred-1')).toBe(false);

		await a.socialLinks?.insertSocialLink({
			provider: 'g',
			accountId: '1',
			userId,
			email: null,
			createdAt: at,
		});
		expect(await b.socialLinks?.deleteSocialLink(userId, 'g', '1')).toBe(false);
		expect(await a.socialLinks?.findSocialLink('g', '1')).not.toBeNull();
	});

	it('counts and pages invitations inside one partition', async () => {
		const db = await fresh();
		const a = createMongoInvitations(db, { partition: 'a' });
		const b = createMongoInvitations(db, { partition: 'b' });
		for (const n of [1, 2, 3]) {
			await a.insertInvitation({
				...invitationOf(`i${n}`, `c${n}`),
				email: `${n}@x.test`,
			});
			await b.insertInvitation({
				...invitationOf(`j${n}`, `d${n}`),
				email: `${n}@x.test`,
			});
		}
		expect(
			await a.countScopeInvitations?.('org', {
				status: null,
				role: null,
				ref: null,
			}),
		).toBe(3);
		const page = await a.listScopeInvitations('org', {
			status: null,
			first: 2,
			after: null,
			order: 'desc',
		});
		expect(page.items.map((i) => i.id)).toEqual(['i3', 'i2']);
		const next = await a.listScopeInvitations('org', {
			status: null,
			first: 2,
			after: page.nextCursor,
			order: 'desc',
		});
		expect(next.items.map((i) => i.id)).toEqual(['i1']);
	});

	it('scopes social links by partition', async () => {
		const db = await fresh();
		const a = createMongoStores(db, { partition: 'a' });
		const b = createMongoStores(db, { partition: 'b' });
		const userId = mintId();
		const link = {
			provider: 'google',
			accountId: 'g-1',
			userId,
			email: null,
			createdAt: at,
		};
		await a.socialLinks?.insertSocialLink(link);

		expect(await b.socialLinks?.findSocialLink('google', 'g-1')).toBeNull();
		expect(await b.socialLinks?.listUserSocialLinks(userId)).toEqual([]);
		await b.socialLinks?.insertSocialLink({ ...link, userId: mintId() });
		expect((await a.socialLinks?.findSocialLink('google', 'g-1'))?.userId).toBe(
			userId,
		);
		expect(await b.socialLinks?.deleteSocialLink(userId, 'google', 'g-1')).toBe(
			false,
		);
		await a.socialLinks?.insertSocialLink({
			...link,
			accountId: 'g-2',
			userId: mintId(),
		});
		expect(await a.socialLinks?.countSocialLinks?.('google')).toBe(2);
		expect(await b.socialLinks?.countSocialLinks?.('google')).toBe(1);
		expect(await a.socialLinks?.deleteUserSocialLinks(userId)).toBe(1);
	});

	it('stores a document under a key of the partition, with its partition, in its own collection', async () => {
		const db = await fresh();
		const user = await createMongoStores(db, {
			partition: 'a',
		}).users.insertUser(userOf('ada@example.test'));
		const stored = await db.collection('partitionedUsers').findOne({});
		expect(stored).toMatchObject({
			_id: JSON.stringify(['a', user.id]),
			partition: 'a',
		});
		expect(await db.collection('users').countDocuments()).toBe(0);
	});

	it('leads every non-TTL index with the partition, keeps TTL indexes on their own field', async () => {
		const db = await fresh();
		const heads: Record<string, Record<string, unknown>> = {};
		for (const name of [
			'partitionedUsers',
			'partitionedSessions',
			'partitionedTokens',
			'partitionedSocialLinks',
			'partitionedPasskeys',
			'partitionedInvitations',
		]) {
			for (const index of await db.collection(name).indexes()) {
				if (index.name === '_id_') continue;
				if (index.expireAfterSeconds !== undefined) {
					expect(Object.keys(index.key)).toEqual(['expiresAt']);
					continue;
				}
				expect(Object.keys(index.key)[0]).toBe('partition');
				heads[`${name}.${index.name}`] = index.key;
			}
		}
		expect(heads['partitionedUsers.loginUnique']).toEqual({
			partition: 1,
			type: 1,
			logins: 1,
		});
		expect(heads['partitionedPasskeys.credentialIdUnique']).toEqual({
			partition: 1,
			credentialId: 1,
		});
		expect(heads['partitionedSessions.tokenHashUnique']).toEqual({
			partition: 1,
			tokenHash: 1,
		});
		expect(heads['partitionedInvitations.pendingUnique']).toEqual({
			partition: 1,
			scope: 1,
			email: 1,
		});
	});

	it('scopes invitations: the same code and pending address in two partitions', async () => {
		const db = await fresh();
		const a = createMongoInvitations(db, { partition: 'a' });
		const b = createMongoInvitations(db, { partition: 'b' });

		expect(await a.insertInvitation(invitationOf('i-a', 'code'))).toBe(true);
		expect(await a.insertInvitation(invitationOf('i-a2', 'code2'))).toBe(false);
		expect(await b.findInvitation('i-a')).toBeNull();
		expect(await b.findInvitationByCodeHash('code')).toBeNull();
		expect(await b.insertInvitation(invitationOf('i-b', 'code'))).toBe(true);

		expect((await a.findInvitationByCodeHash('code'))?.id).toBe('i-a');
		expect(
			(await b.findPendingInvitation?.('org', 'new@example.test'))?.id,
		).toBe('i-b');
		expect(await b.countPendingInvitations('org', at)).toBe(1);
		expect(
			(
				await a.listScopeInvitations('org', {
					status: null,
					first: 10,
					after: null,
				})
			).items.map((i) => i.id),
		).toEqual(['i-a']);
		expect(await b.updateInvitation('i-a', 0, { updatedAt: later })).toBeNull();
		expect(
			(await a.updateInvitation('i-a', 0, { updatedAt: later }))?.version,
		).toBe(1);
		expect(await b.deleteScopeInvitations('org')).toBe(1);
		expect(await a.findInvitation('i-a')).not.toBeNull();
	});
});

describe('the unpartitioned layout', () => {
	it('is as it was: a plain _id, no partition field, no partitioned collection', async () => {
		opened += 1;
		const db = server.client.db(`janusPartitions${opened}`);
		await syncMongoStores(db);
		await syncMongoInvitations(db);
		const user = await createMongoStores(db).users.insertUser(
			userOf('ada@example.test'),
		);
		await createMongoInvitations(db).insertInvitation(invitationOf('i-1', 'c'));

		expect(await db.collection('users').findOne({})).toMatchObject({
			_id: user.id,
		});
		expect(
			await db.collection('users').findOne({ partition: { $exists: true } }),
		).toBeNull();
		expect(
			await db.collection('invitations').findOne({ _id: 'i-1' as never }),
		).not.toBeNull();
		const names = (await db.listCollections().toArray()).map((c) => c.name);
		expect(names.filter((n) => n.startsWith('partitioned'))).toEqual([]);
		const login = (await db.collection('users').indexes()).find(
			(i) => i.name === 'loginUnique',
		);
		expect(login?.key).toEqual({ type: 1, logins: 1 });
	});

	it('does not see a partition, and a partition does not see it', async () => {
		const db = await fresh();
		await syncMongoStores(db);
		const plain = createMongoStores(db);
		const scoped = createMongoStores(db, { partition: 'a' });
		const user = await plain.users.insertUser(userOf('ada@example.test'));
		expect(await scoped.users.findUser(user.id)).toBeNull();
		const inA = await scoped.users.insertUser(userOf('ada@example.test'));
		expect(await plain.users.findUser(inA.id)).toBeNull();
	});
});

describe('the partition option', () => {
	it('refuses a partition that is not a non-empty string', () => {
		const db = server.client.db('janusPartitionsWiring');
		for (const partition of ['', 1, null, undefined]) {
			expect(() => createMongoStores(db, { partition } as never)).toThrow(
				'createMongoStores: partition must be a non-empty string',
			);
			expect(() => createMongoInvitations(db, { partition } as never)).toThrow(
				'createMongoInvitations: partition must be a non-empty string',
			);
		}
	});
});
