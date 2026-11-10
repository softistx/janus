/** What the second-factor resolver specs share. */

import { askOf } from './client.fixtures';
import { instance } from './instance.fixtures';
import { type Policy, yogaOf } from './schema.fixtures';

export * from './client.fixtures';
export { email, password } from './instance.fixtures';
export type { Policy } from './schema.fixtures';

export function setup(policy: Policy & { device?: boolean } = {}) {
	const made = instance(policy.device === true ? { device: true } : {});
	return { ...made, ask: askOf(yogaOf(made, policy)) };
}

export type Harness = ReturnType<typeof setup>;
