import type {
  CommonEndpoint,
  HyperswitchEnvironment,
  OverrideEndpointConfiguration,
  OverrideEndpoints,
} from './fetchVaultDetails';

/* A custom endpoint is used only when the whole URL is well formed: https
   (http too with sandbox or integ keys, so local servers keep working), then a
   host name, IPv4 address or [IPv6] address, an optional port from 1 to 65535,
   and after that only an optional path, query or fragment. No credentials,
   spaces or control characters. The ReScript SDK applies the same rule
   (GlobalHooks.isWellFormedEndpoint); both run the same test cases. */
export function isWellFormedEndpoint(
  endpoint: unknown,
  allowHttp: boolean
): boolean {
  if (typeof endpoint !== 'string') return false;
  const match =
    // eslint-disable-next-line no-control-regex
    /^(https?):\/\/([^/?#\s]+?)(?::(\d{1,5}))?(?:[/?#][^\s\x00-\x1f\x7f]*)?$/i.exec(
      endpoint
    );
  if (!match) return false;
  const [, scheme, host, port] = match as unknown as [
    string,
    string,
    string,
    string | undefined
  ];
  if (scheme.toLowerCase() === 'http' && !allowHttp) return false;
  if (port !== undefined) {
    const number = Number(port);
    if (number < 1 || number > 65535) return false;
  }
  if (host.startsWith('['))
    return /^\[(?=[^\]]*:[^\]]*:)[0-9a-f:.]+\]$/i.test(host);
  if (/^[\d.]+$/.test(host)) {
    return /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/.test(
      host
    );
  }
  return (
    host.length <= 253 &&
    /^[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?)*$/i.test(
      host
    )
  );
}

const warned = new Set<string>();

/* Never in production: plain http. A rejected endpoint is ignored, so the
   default one is used and the sdkAuthorization never goes to it. */
export function isAllowedEndpoint(
  endpoint: string,
  environment: HyperswitchEnvironment
): boolean {
  const allowed = isWellFormedEndpoint(endpoint, environment !== 'PROD');
  if (!allowed && !warned.has(endpoint)) {
    warned.add(endpoint);
    console.warn(
      `Hyperswitch: ignoring custom endpoint "${endpoint}". Use a complete https:// URL (http:// is only allowed with sandbox keys).`
    );
  }
  return allowed;
}

/* customEndpoints without the endpoints isAllowedEndpoint rejects, for code
   that hands them on (the detached card form). */
export function allowedCustomEndpoints(
  custom: CommonEndpoint | OverrideEndpoints | undefined,
  environment: HyperswitchEnvironment
): CommonEndpoint | OverrideEndpoints | undefined {
  if (!custom) return undefined;
  if ('commonEndpoint' in custom) {
    return isAllowedEndpoint(custom.commonEndpoint, environment)
      ? custom
      : undefined;
  }
  const kept: OverrideEndpointConfiguration = {};
  for (const [name, endpoint] of Object.entries(
    custom.overrideEndpoints ?? {}
  ) as [keyof OverrideEndpointConfiguration, string | undefined][]) {
    if (endpoint !== undefined && isAllowedEndpoint(endpoint, environment)) {
      kept[name] = endpoint;
    }
  }
  return Object.keys(kept).length > 0 ? { overrideEndpoints: kept } : undefined;
}
