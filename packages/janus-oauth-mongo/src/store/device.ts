import { StoreFailure } from '@softistx/janus';
import {
	OAUTH_DEVICE_SLOW_DOWN_MS,
	type OAuthDeviceDecision,
	type OAuthDevicePoll,
	type OAuthDevicePollExpectation,
	type OAuthStore,
} from '@softistx/janus-oauth';
import type { Filter } from 'mongodb';
import { detailsToDocument } from '../details-field';
import { toDevice, toDeviceDocument } from '../records-device';
import {
	duplicateOf,
	onDeviceCode,
	run,
	unexpectedDuplicate,
} from '../translate';
import type { StoreContext } from './context';
import { decode, encode, keyOf, where } from './scope';

type DeviceMethods = Required<
	Pick<
		OAuthStore,
		| 'insertDeviceAuthorization'
		| 'findDeviceAuthorization'
		| 'decideDeviceAuthorization'
		| 'pollDeviceAuthorization'
	>
>;

type Document = Parameters<
	StoreContext['collections']['devices']['insertOne']
>[0];

/** A poll that lost a race with another poll of the same device code reads again; this many rounds, which only a hammering client ever uses up. */
const POLL_ROUNDS = 5;

/** What a decision writes: its status, and for an approval the user, the grant, the scopes, the authorization details and the OpenID fields it carries. */
function decisionFields(
	decision: OAuthDeviceDecision,
): Record<string, unknown> {
	if (decision.status === 'denied') return { status: 'denied' };
	return {
		status: 'approved',
		userId: decision.userId,
		grantId: decision.grantId,
		scopes: [...decision.scopes],
		...(decision.authTime === undefined
			? {}
			: { authTime: new Date(decision.authTime.getTime()) }),
		...(decision.amr === undefined ? {} : { amr: [...decision.amr] }),
		...(decision.acr === undefined ? {} : { acr: decision.acr }),
		...(decision.sid === undefined ? {} : { sid: decision.sid }),
		...detailsToDocument(decision),
	};
}

/**
 * Whether the record may be polled at `now`: never polled, or `intervalMs`
 * has passed since the last poll. The filter form of the memory store's
 * `tooFast`, decided by the server with the `now` the caller passes.
 */
const respected = (now: Date) => ({
	$expr: {
		$or: [
			{ $eq: ['$lastPolledAt', null] },
			{ $lte: [{ $add: ['$lastPolledAt', '$intervalMs'] }, now] },
		],
	},
});

/** What a poll that matched nothing answers from the record it reads back; `undefined` when the record is still open, so the poll lost a race and looks again. */
function classify(
	partition: StoreContext['partition'],
	found: Document | null,
	now: Date,
): OAuthDevicePoll | undefined {
	if (found === null) return { status: 'absent' };
	if (found.consumedAt !== null) {
		return {
			status: 'replayed',
			authorization: toDevice(decode(partition, found)),
		};
	}
	if (found.expiresAt.getTime() <= now.getTime()) return { status: 'expired' };
	if (found.status === 'denied') return { status: 'denied' };
	return undefined;
}

/**
 * One poll, in the order of the port. Each step is **one conditional write**
 * on one document, so of concurrent polls exactly one wins each transition;
 * a poll that matched nothing reads the record to say why.
 */
async function poll(
	{ collections, partition }: StoreContext,
	deviceCodeHash: string,
	now: Date,
	expect: OAuthDevicePollExpectation,
): Promise<OAuthDevicePoll> {
	const { devices } = collections;
	// A foreign client or resource never matches any filter below, and the
	// read-back answers `absent` for it: nothing is written.
	const mine: Filter<Document> = {
		_id: keyOf(partition, deviceCodeHash),
		clientId: expect.clientId,
		...(expect.resource === null ? {} : { resource: expect.resource }),
	};
	const live = { ...mine, consumedAt: null, expiresAt: { $gt: now } };
	const stamp = new Date(now.getTime());

	for (let round = 0; round < POLL_ROUNDS; round += 1) {
		const approved = await devices.findOneAndUpdate(
			{ ...live, status: 'approved', ...respected(now) },
			{ $set: { consumedAt: stamp, lastPolledAt: stamp } },
			{ returnDocument: 'before' },
		);
		if (approved !== null) {
			return {
				status: 'approved',
				authorization: toDevice(decode(partition, approved)),
			};
		}
		const pending = await devices.findOneAndUpdate(
			{ ...live, status: 'pending', ...respected(now) },
			{ $set: { lastPolledAt: stamp } },
			{ projection: { _id: 1 } },
		);
		if (pending !== null) return { status: 'pending' };

		// Too fast, still open: +5 s on the stored interval, and the poll counts.
		const slowed = await devices.findOneAndUpdate(
			{
				...live,
				status: { $in: ['pending', 'approved'] },
				$nor: [respected(now)],
			},
			[
				{
					$set: {
						intervalMs: { $add: ['$intervalMs', OAUTH_DEVICE_SLOW_DOWN_MS] },
						lastPolledAt: stamp,
					},
				},
			],
			{ returnDocument: 'after' },
		);
		if (slowed !== null) {
			return { status: 'slow_down', intervalMs: slowed.intervalMs };
		}

		// Nothing matched: it is handed over, lapsed, denied, not this poller's or not there.
		const verdict = classify(partition, await devices.findOne(mine), now);
		if (verdict !== undefined) return verdict;
		// Still open: another poll changed it between our writes; look again.
	}
	throw new StoreFailure(
		'oauthStore.pollDeviceAuthorization: the store could not answer',
		{
			operation: 'pollDeviceAuthorization',
			cause: new Error(
				`the poll kept losing to concurrent polls of the same device code, ${POLL_ROUNDS} rounds`,
			),
		},
	);
}

/** The device authorizations (RFC 8628): one document per request, keyed by the device code's hash. */
export function deviceStore(context: StoreContext): DeviceMethods {
	const { collections, partition } = context;
	const { devices } = collections;
	return {
		insertDeviceAuthorization: (authorization) =>
			run('insertDeviceAuthorization', async () => {
				const duplicate = await duplicateOf(
					devices.insertOne(encode(partition, toDeviceDocument(authorization))),
				);
				if (duplicate === null) return true;
				// Either unique key held: the port answers `false` and writes nothing.
				if (onDeviceCode(duplicate)) return false;
				throw unexpectedDuplicate('insertDeviceAuthorization', duplicate);
			}),

		findDeviceAuthorization: (userCodeHash) =>
			run('findDeviceAuthorization', async () => {
				const found = await devices.findOne({
					...where(partition),
					userCodeHash,
				});
				return found === null ? null : toDevice(decode(partition, found));
			}),

		decideDeviceAuthorization: (userCodeHash, decision, now) =>
			run('decideDeviceAuthorization', async () => {
				// **One conditional write**: of concurrent decisions, one matches `pending`.
				const decided = await devices.findOneAndUpdate(
					{
						...where(partition),
						userCodeHash,
						status: 'pending',
						expiresAt: { $gt: now },
					},
					{
						$set: decisionFields(decision),
						// An approval carrying no details removes the asked ones.
						...(decision.status === 'approved' &&
						decision.authorizationDetails === undefined
							? { $unset: { authorizationDetails: '' as const } }
							: {}),
					},
					{ returnDocument: 'after' },
				);
				return decided === null ? null : toDevice(decode(partition, decided));
			}),

		pollDeviceAuthorization: (deviceCodeHash, now, expect) =>
			run('pollDeviceAuthorization', () =>
				poll(context, deviceCodeHash, now, expect),
			),
	};
}
