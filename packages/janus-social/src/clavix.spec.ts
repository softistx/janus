import { expect, test } from 'bun:test';
import { clavix } from './clavix';
import { oidcStepUp } from './oidc-step-up';

test('the deprecated alias is the very same function as oidcStepUp', () => {
	expect(clavix).toBe(oidcStepUp);
});
