import { Fragment, useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';

import { fieldChange } from '../../core/fieldChange';
import type { ProviderAdapter } from '../../core/ProviderAdapter';
import { errorResult, messageOf } from '../../core/results';
import type { ElementType, TokenizeResult } from '../../core/types';
import type { VgsTokenizeOptions, VgsVaultData } from './types';

declare const require: (moduleId: string) => unknown;

type VgsSdk = any;

let vgsSdk: VgsSdk | null = null;
try {
  vgsSdk = require('@vgs/collect-react-native') as VgsSdk;
} catch {
  vgsSdk = null;
}

export const vgsSdkAvailable = vgsSdk != null;

const { VGSCollect, VGSTextInput, VGSCardInput, VGSCVCInput } =
  vgsSdk ?? ({} as VgsSdk);

type VGSCollect = InstanceType<VgsSdk['VGSCollect']>;

const VAULT_TYPE = 'vgs' as const;

const FIELD_CONFIG: Record<
  ElementType,
  { fieldName: string; type: 'card' | 'expDate' | 'cvc' | 'cardHolderName' }
> = {
  cardNumber: { fieldName: 'card_number', type: 'card' },
  cardExpiry: { fieldName: 'expiration_date', type: 'expDate' },
  cardCvc: { fieldName: 'card_cvc', type: 'cvc' },
  cardholderName: { fieldName: 'card_holder', type: 'cardHolderName' },
};

const FIELD_COMPONENT: Partial<Record<ElementType, typeof VGSTextInput>> = {
  cardNumber: VGSCardInput,
  cardCvc: VGSCVCInput,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateVaultData(raw: unknown): VgsVaultData {
  if (!isRecord(raw) || typeof raw.vaultId !== 'string' || !raw.vaultId) {
    throw new Error(
      'VGS vaultData requires a non-empty string "vaultId". Received: ' +
        JSON.stringify(raw)
    );
  }
  return raw as unknown as VgsVaultData;
}

const Host: ProviderAdapter['Host'] = ({
  vaultData,
  onReady,
  onError,
  children,
}) => {
  const data = vaultData as VgsVaultData;
  const collectorRef = useRef<VGSCollect | null>(null);

  useEffect(() => {
    try {
      const collector = new VGSCollect(data.vaultId, data.environment);
      if (data.routeId) collector.setRouteId(data.routeId);
      collectorRef.current = collector;

      if (data.cname) {
        collector
          .setCname(data.cname)
          .then(() => onReady(collector))
          .catch(onError);
      } else {
        onReady(collector);
      }
    } catch (error) {
      onError(error);
    }
  }, [
    data.vaultId,
    data.environment,
    data.routeId,
    data.cname,
    onReady,
    onError,
  ]);

  return <Fragment>{children}</Fragment>;
};

interface VgsFieldState {
  isValid?: boolean;
  isEmpty?: boolean;
  isFocused?: boolean;
  isDirty?: boolean;
  validationErrors?: string[];
  cardBrand?: string;
}

const Field: ProviderAdapter['Field'] = ({
  elementType,
  collector,
  placeholder,
  styles,
  onChange,
  onFocus,
  onBlur,
}) => {
  const config = FIELD_CONFIG[elementType];
  const focusedRef = useRef(false);

  const flatStyle = StyleSheet.flatten(styles?.container) as
    { height?: number } | undefined;
  const containerHeight =
    typeof flatStyle?.height === 'number' ? flatStyle.height : undefined;

  const handleState = (state: unknown) => {
    const s = (state ?? {}) as VgsFieldState;
    onChange?.(
      fieldChange(elementType, {
        empty: Boolean(s.isEmpty),
        valid: Boolean(s.isValid),
        touched: Boolean(s.isDirty),
        brand: s.cardBrand,
        error: s.validationErrors?.[0],
      })
    );
    const focused = Boolean(s.isFocused);
    if (focused !== focusedRef.current) {
      focusedRef.current = focused;
      (focused ? onFocus : onBlur)?.({ elementType });
    }
  };

  const common = {
    collector: collector as VGSCollect,
    fieldName: config.fieldName,
    placeholder,
    containerStyle: styles?.container as object | undefined,
    textStyle: styles?.input as object | undefined,
    onStateChange: handleState,
  };
  const Specialized = FIELD_COMPONENT[elementType];
  return Specialized ? (
    <Specialized {...common} containerHeight={containerHeight} />
  ) : (
    <VGSTextInput {...common} type={config.type} />
  );
};

/* The response is whatever the route's upstream returns, so it can hold far more
   than tokens (headers, echoed request data, account details). Only these names
   leave as tokens: the aliases of the fields this adapter collects, and the
   Hyperswitch payment method token. */
const TOKEN_FIELD_NAMES = new Set<string>([
  ...Object.values(FIELD_CONFIG).map((config) => config.fieldName),
  'payment_method_token',
]);

function pickTokenFields(
  source: unknown,
  tokens: Record<string, string>
): void {
  if (!isRecord(source)) return;
  for (const [name, value] of Object.entries(source)) {
    if (TOKEN_FIELD_NAMES.has(name) && typeof value === 'string' && value) {
      tokens[name] = value;
    }
  }
}

function extractTokens(body: unknown): Record<string, string> | undefined {
  if (!isRecord(body)) return undefined;
  const tokens: Record<string, string> = {};
  // VGS's echo upstream returns the aliased request under `json`.
  pickTokenFields(body.json, tokens);
  pickTokenFields(body, tokens);
  // A Hyperswitch payment method session answers with the token nested.
  const associated = Array.isArray(body.associated_payment_methods)
    ? body.associated_payment_methods[0]
    : undefined;
  const sessionToken = isRecord(associated)
    ? associated.payment_method_token
    : undefined;
  if (
    !tokens.payment_method_token &&
    isRecord(sessionToken) &&
    typeof sessionToken.data === 'string' &&
    sessionToken.data
  ) {
    tokens.payment_method_token = sessionToken.data;
  }
  return Object.keys(tokens).length > 0 ? tokens : undefined;
}

async function readResponseBody(response: any): Promise<unknown> {
  if (response && typeof response.json === 'function') {
    try {
      return await response.json();
    } catch {
      if (typeof response.text === 'function') {
        try {
          return await response.text();
        } catch {
          return undefined;
        }
      }
      return undefined;
    }
  }
  return response;
}

const tokenize: ProviderAdapter['tokenize'] = async (
  collector,
  providerData
): Promise<TokenizeResult> => {
  const options = (providerData ?? {}) as VgsTokenizeOptions;
  const vgs = collector as VGSCollect;
  try {
    const { status, response } = await vgs.submit(
      options.path ?? '/post',
      options.method ?? 'POST',
      options.extraData
    );
    const body = await readResponseBody(response);

    if (status >= 200 && status < 300) {
      return {
        status: 'success',
        vaultType: VAULT_TYPE,
        data: {
          raw: body,
          tokens: extractTokens(body),
        },
      };
    }

    return errorResult(
      VAULT_TYPE,
      'tokenization_failed',
      `VGS returned status ${status}.`
    );
  } catch (error) {
    return errorResult(VAULT_TYPE, 'tokenization_failed', messageOf(error));
  }
};

const createCollector = async (vaultData: unknown): Promise<VGSCollect> => {
  const data = vaultData as VgsVaultData;
  const collector = new VGSCollect(data.vaultId, data.environment);
  if (data.routeId) collector.setRouteId(data.routeId);
  if (data.cname) await collector.setCname(data.cname);
  return collector;
};

export const vgsAdapter: ProviderAdapter = {
  vaultType: VAULT_TYPE,
  validateVaultData,
  createCollector,
  Host,
  Field,
  tokenize,
};
