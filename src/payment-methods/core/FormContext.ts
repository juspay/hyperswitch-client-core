import { createContext } from 'react';
import type { ProviderAdapter } from './ProviderAdapter';
import type { FormLog } from '../logging/formLog';
import type { MountedField } from './savedCard';
import type {
  Appearance,
  ElementType,
  FieldChange,
  FieldOptions,
  FormStatus,
  TokenizeResult,
  VaultType,
} from './types';

export interface FormContextValue {
  vaultType: VaultType | undefined;
  adapter: ProviderAdapter | null;
  collector: unknown | undefined;
  status: FormStatus;

  appearances: readonly Appearance[];
  unstyled?: boolean;
  tokenize: (providerData?: unknown) => Promise<TokenizeResult>;

  /* `owner` as for registerField below. */
  reportChange: (change: FieldChange, owner?: object) => void;

  /* `owner` names the field (any object, the same for its whole life), so that
     a second field of the type can go without taking the first one's place. */
  registerField: (
    elementType: ElementType,
    options?: FieldOptions,
    owner?: object
  ) => void;

  forgetField: (elementType: ElementType, owner?: object) => void;

  /* The form's logs; absent outside a session. */
  log?: FormLog;
}

export type { MountedField };

export const FormContext = createContext<FormContextValue | null>(null);
