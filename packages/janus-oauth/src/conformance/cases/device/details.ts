import { equal } from '../../assert';
import {
	awkwardDetails,
	keepsDetails,
	lacksDetails,
	narrowerDetails,
	scribble,
} from '../../details-fixtures';
import {
	approvalOf,
	at,
	deviceOf,
	deviceStoreOf,
	hashOf,
} from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

export const deviceDetailsCases: readonly OAuthStoreCase[] = [
	{
		id: 'device.authorizationDetailsDecision',
		group: 'device',
		name: 'keeps the authorization details a device authorization asked for; an approval stores the details it carries (possibly fewer) or removes them, and a denial leaves them',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const asked = awkwardDetails();
			const record = deviceOf({ authorizationDetails: asked });
			await device.insertDeviceAuthorization(record);
			scribble(asked);
			await keepsDetails(
				() => device.findDeviceAuthorization(record.userCodeHash),
				awkwardDetails(),
				'findDeviceAuthorization of a pending record',
			);
			const decided = await device.decideDeviceAuthorization(
				record.userCodeHash,
				approvalOf({ authorizationDetails: narrowerDetails() }),
				at(1_000),
			);
			equal(
				decided?.authorizationDetails,
				narrowerDetails(),
				'the decided record carries the approved details',
			);
			await keepsDetails(
				() => device.findDeviceAuthorization(record.userCodeHash),
				narrowerDetails(),
				'findDeviceAuthorization after the approval',
			);
			const polled = await device.pollDeviceAuthorization(
				record.deviceCodeHash,
				at(10_000),
				{ clientId: record.clientId, resource: null },
			);
			equal(
				polled.status === 'approved'
					? polled.authorization.authorizationDetails
					: 'not approved',
				narrowerDetails(),
				'the poll hands the approved details over',
			);

			const bare = deviceOf({
				deviceCodeHash: hashOf('device-bare'),
				userCodeHash: hashOf('user-bare'),
				authorizationDetails: awkwardDetails(),
			});
			await device.insertDeviceAuthorization(bare);
			lacksDetails(
				await device.decideDeviceAuthorization(
					bare.userCodeHash,
					approvalOf(),
					at(1_000),
				),
				'an approval carrying no details removes the asked ones',
			);

			const denied = deviceOf({
				deviceCodeHash: hashOf('device-denied'),
				userCodeHash: hashOf('user-denied'),
				authorizationDetails: awkwardDetails(),
			});
			await device.insertDeviceAuthorization(denied);
			equal(
				(
					await device.decideDeviceAuthorization(
						denied.userCodeHash,
						{ status: 'denied' },
						at(1_000),
					)
				)?.authorizationDetails,
				awkwardDetails(),
				'a denial leaves the asked details',
			);
		},
	},
];
