import type { ApiKeyCase } from '../../types';
import { apiKeyUpdateConditionalCases } from './conditional';
import { apiKeyUpdateFieldCases } from './fields';

export const apiKeyUpdateCases: readonly ApiKeyCase[] = [
	...apiKeyUpdateFieldCases,
	...apiKeyUpdateConditionalCases,
];
