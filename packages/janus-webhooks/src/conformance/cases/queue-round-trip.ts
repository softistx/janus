import type { UserEventType } from '@softistx/janus';
import { equal, ok } from '../assert';
import { at, claimAll, eventOf, only, T0 } from '../fixtures';
import type { WebhookQueueCase } from '../types';

const group = 'queue';

/** Every user event type: each must come back as it was written. */
const TYPES: readonly UserEventType[] = [
	'user.created',
	'user.emailVerified',
	'user.phoneVerified',
	'user.passwordReset',
	'user.passwordChanged',
	'user.emailChanged',
	'user.phoneChanged',
	'user.secondFactorEnabled',
	'user.secondFactorDisabled',
	'user.recoveryCodesRegenerated',
	'user.recoveryCodeUsed',
	'user.newDeviceSignedIn',
	'user.avatarChanged',
	'user.avatarRemoved',
	'user.socialLinked',
	'user.socialUnlinked',
	'user.passkeyAdded',
	'user.passkeyRemoved',
	'user.passkeyCloneSuspected',
	'user.apiKeyCreated',
	'user.apiKeyRevoked',
	'user.deleted',
];

/** What an insert keeps, and what a claim answers. */
/** What a claim answers of what an insert kept. */
export const roundTripCases: readonly WebhookQueueCase[] = [
	{
		id: 'queue.roundTrip',
		group,
		name: 'answers the event byte for byte, its date to the millisecond, one attempt and no failure yet',
		async run({ queue }) {
			const event = eventOf({
				userType: 'Ｒ:1 — ÿ',
				occurredAt: new Date(T0 - 1_234),
			});
			equal(
				await queue.insertDeliveries(event, ['crm'], at(0)),
				1,
				'insertDeliveries: how many were new',
			);

			const claimed = only(
				await claimAll(queue, ['crm'], at(0)),
				'claimDeliveries of a delivery due',
			);
			const { lease, ...rest } = claimed;
			equal(
				rest,
				{
					id: `${event.id}:user.created:crm`,
					event,
					endpoint: 'crm',
					attempts: 1,
					failed: null,
				},
				'claimDeliveries answers the delivery as inserted',
			);
			ok(
				claimed.event.occurredAt instanceof Date,
				'claimDeliveries: event.occurredAt is a Date, not a string or a number',
			);
			ok(
				typeof lease === 'string' && lease.length > 0,
				'claimDeliveries: lease is a string that is not empty',
			);
		},
	},
	{
		id: 'queue.everyType',
		group,
		name: 'answers each event type as it was written',
		async run({ queue }) {
			const events = TYPES.map((type) => eventOf({ type }));
			for (const event of events) {
				await queue.insertDeliveries(event, ['crm'], at(0));
			}

			const claimed = await claimAll(queue, ['crm'], at(0));
			equal(
				claimed.map((one) => one.event.type).sort(),
				[...TYPES].sort(),
				'claimDeliveries answers every event type as inserted',
			);
			for (const one of claimed) {
				equal(
					one.id,
					`${one.event.id}:${one.event.type}:crm`,
					'claimDeliveries: the id names the type of the event it holds',
				);
			}
		},
	},
	{
		id: 'queue.provider',
		group,
		name: 'answers the provider of a social event, and none on an event that has none',
		async run({ queue }) {
			const linked = eventOf({ type: 'user.socialLinked', provider: 'google' });
			const plain = eventOf({ type: 'user.created' });
			await queue.insertDeliveries(linked, ['crm'], at(0));
			await queue.insertDeliveries(plain, ['crm'], at(0));

			const claimed = await claimAll(queue, ['crm'], at(0));
			equal(
				claimed.map((one) => one.event).sort((a, b) => (a.id < b.id ? -1 : 1)),
				[linked, plain].sort((a, b) => (a.id < b.id ? -1 : 1)),
				'claimDeliveries answers the events as inserted: provider only on the social one',
			);
		},
	},
	{
		id: 'queue.genericEvent',
		group,
		name: 'answers an event of any type with its data, as written, beside a user event',
		async run({ queue }) {
			const generic = {
				id: 'evt_1',
				type: 'order.created',
				occurredAt: new Date(T0 - 1_234),
				data: {
					orderId: 'o_1',
					lines: [{ sku: 'Ｒ:1 — ÿ', qty: 2 }],
					paid: false,
				},
			};
			const user = eventOf();
			await queue.insertDeliveries(generic, ['crm'], at(0));
			await queue.insertDeliveries(user, ['crm'], at(0));

			const claimed = await claimAll(queue, ['crm'], at(0));
			const held = claimed.find((one) => one.event.id === generic.id);
			equal(
				held?.event,
				generic,
				'claimDeliveries answers a generic event as inserted, its data included',
			);
			equal(
				held?.id,
				'evt_1:order.created:crm',
				'claimDeliveries: the id names the type of the generic event',
			);
			ok(
				held?.event.occurredAt instanceof Date,
				'claimDeliveries: a generic event’s occurredAt is a Date',
			);
			equal(
				claimed.find((one) => one.event.id === user.id)?.event,
				user,
				'claimDeliveries answers a user event as inserted, beside a generic one',
			);
		},
	},
];
