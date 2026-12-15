import type {
  Appearance,
  CvcIconDisplay,
  ElementType,
  ErrorDisplay,
  FieldOptions,
  FieldStyles,
  LabelBehavior,
  TokenizeResult,
  VaultDetails,
} from '../core/types';
import type { HyperswitchConfiguration } from '../session/config';

/* The contract between this bundle and the native SDK that hosts it;
   protocolVersion is how the two sides notice they have drifted.

   Every form and every field is a React root of its own, named only by its root
   tag. The host asks for something by changing a root's props, with a new
   attempt number for each request. */
export const PROTOCOL_VERSION = 2;

export const NATIVE_MODULE = 'HyperPaymentMethodsModule';

/* Viewless. One per form: it owns the form, so ending it ends the form. */
export const FORM_COMPONENT = 'HyperPaymentMethodsForm';

/* One per field view the merchant places. */
export const FIELD_COMPONENT = 'HyperPaymentMethodsField';

export const SURFACE_TYPE_FORM = 'paymentMethodsForm';
export const SURFACE_TYPE_FIELD = 'paymentMethodsField';

export const ELEMENT_TYPES: readonly ElementType[] = [
  'cardNumber',
  'cardExpiry',
  'cardCvc',
  'cardholderName',
];

/* A request in a root's props. The same attempt again is the same request. */
export interface Request {
  attempt: number;
}

/* What the host may ask of a form, and of a field. */
export const FORM_REQUESTS = ['tokenize'] as const;
export const FIELD_REQUESTS = ['focus', 'blur', 'clear'] as const;

export type FieldRequestName = (typeof FIELD_REQUESTS)[number];

interface DescriptorBase {
  protocolVersion: number;
}

export interface FormDescriptor extends DescriptorBase {
  type: typeof SURFACE_TYPE_FORM;
  hyper: HyperswitchConfiguration;
  sdkAuthorization?: string;
  vaultDetails?: VaultDetails;
  appearance?: Appearance;
  locale?: string;
  readyTimeoutMs?: number;
  /* Answered by PM_TOKENIZE_RESULT, which names the attempt. */
  tokenize?: Request & { providerData?: unknown };
}

/* The host changes a running field's options by sending its props again. */
export interface FieldDescriptor
  extends DescriptorBase, Partial<Record<FieldRequestName, Request>> {
  type: typeof SURFACE_TYPE_FIELD;
  /* The root tag of the field's form. */
  formTag: number;
  elementType: ElementType;
  placeholder?: string;
  label?: string;
  labelBehavior?: LabelBehavior;
  errorDisplay?: ErrorDisplay;
  unstyled?: boolean;
  cvcIcon?: CvcIconDisplay;
  options?: FieldOptions;
  styles?: FieldStyles;
  testID?: string;
}

export const FieldEvent = {
  Ready: 'PM_FIELD_READY',
  Change: 'PM_FIELD_CHANGE',
  Focus: 'PM_FIELD_FOCUS',
  Blur: 'PM_FIELD_BLUR',
  Layout: 'PM_LAYOUT',
  Error: 'PM_FIELD_ERROR',
} as const;

export const FormEvent = {
  Ready: 'PM_FORM_READY',
  Change: 'PM_FORM_CHANGE',
  Error: 'PM_FORM_ERROR',
  TokenizeResult: 'PM_TOKENIZE_RESULT',
} as const;

export type FieldEventName = (typeof FieldEvent)[keyof typeof FieldEvent];
export type FormEventName = (typeof FormEvent)[keyof typeof FormEvent];

export interface TokenizeResultPayload {
  attempt: number;
  result: TokenizeResult;
}
