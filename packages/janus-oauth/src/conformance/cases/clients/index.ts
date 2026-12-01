import type { OAuthStoreCase } from '../../types';
import { clientRecordCases } from './records';
import { clientSettingCases } from './settings';
import { clientUriCases } from './uris';

export const clientCases: readonly OAuthStoreCase[] = [
	...clientRecordCases,
	...clientUriCases,
	...clientSettingCases,
];
