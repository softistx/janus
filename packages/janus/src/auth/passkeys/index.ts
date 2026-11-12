/**
 * Passkeys: the port a WebAuthn library implements (`verifier.ts`), and the
 * flows `auth.<type>.passkeys` answers — `registration-options.ts`,
 * `register.ts`, `manage.ts`, and with `firstFactor` `sign-in-options.ts`
 * and `sign-in.ts` — with the name they accept (`name.ts`), the
 * view they answer (`view.ts`) and the wiring refusals (`wiring.ts`).
 *
 * Gathered here from the files beside this one.
 */

export { passkeyFlows } from './flows';
export { refusePasskeysWithoutSlot } from './wiring';
