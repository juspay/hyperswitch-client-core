import type {
  CommonEndpoint,
  HyperswitchEnvironment,
  OverrideEndpoints,
} from './fetchVaultDetails';

export interface HyperswitchConfiguration {
  publishableKey: string;
  platformPublishableKey?: string;
  profileId?: string;
  environment?: HyperswitchEnvironment;
  customEndpoints?: CommonEndpoint | OverrideEndpoints;
}

/* The environment a merchant named, in any case: 'sandbox' is SANDBOX, as 'SANDBOX' is. Anything
   else it cannot name (another word, a non-string, nothing) is PROD. The vault reads it the same
   way. */
export function environmentOf(environment: unknown): HyperswitchEnvironment {
  const name = typeof environment === 'string' ? environment.toUpperCase() : '';
  return name === 'PROD_EU' || name === 'SANDBOX' || name === 'INTEG'
    ? name
    : 'PROD';
}
