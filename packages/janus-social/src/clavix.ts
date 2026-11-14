import { oidcStepUp } from './oidc-step-up';
import type { OidcStepUpOptions } from './options';

/** @deprecated use `oidcStepUp`; the same function under its old name. */
export const clavix = oidcStepUp;

/** @deprecated use `OidcStepUpOptions`. */
export type ClavixOptions = OidcStepUpOptions;
