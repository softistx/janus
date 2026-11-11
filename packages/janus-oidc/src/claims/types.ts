/** The wire types of the standard claims: `snake_case`, as OpenID Connect Core spells them. */

/** The postal address claim (OpenID Connect Core §5.1.1). */
export interface OidcAddress {
	readonly formatted?: string;
	readonly street_address?: string;
	readonly locality?: string;
	readonly region?: string;
	readonly postal_code?: string;
	readonly country?: string;
}

/** The standard claims of OpenID Connect Core §5.1, as the specification spells them. */
export interface OidcStandardClaims {
	/** `sub` is the user's id; the provider writes it, so it cannot be given. */
	readonly sub?: never;
	readonly name?: string;
	readonly given_name?: string;
	readonly family_name?: string;
	readonly middle_name?: string;
	readonly nickname?: string;
	readonly preferred_username?: string;
	readonly profile?: string;
	readonly picture?: string;
	readonly website?: string;
	readonly email?: string;
	readonly email_verified?: boolean;
	readonly gender?: string;
	readonly birthdate?: string;
	readonly zoneinfo?: string;
	readonly locale?: string;
	readonly phone_number?: string;
	readonly phone_number_verified?: boolean;
	readonly address?: OidcAddress;
	/** Seconds since the epoch. */
	readonly updated_at?: number;
}
