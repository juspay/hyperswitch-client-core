import type { ElementType } from '../core/types';
import {
  ELEMENT_TYPES,
  PROTOCOL_VERSION,
  SURFACE_TYPE_FIELD,
  SURFACE_TYPE_FORM,
} from './protocol';
import type { FieldDescriptor, FormDescriptor } from './protocol';

interface ReadFailure {
  ok: false;
  message: string;
}

export type ReadResult<Descriptor> =
  { ok: true; descriptor: Descriptor } | ReadFailure;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const isElementType = (value: unknown): value is ElementType =>
  typeof value === 'string' &&
  (ELEMENT_TYPES as readonly string[]).includes(value);

const byName = ([a]: [string, unknown], [b]: [string, unknown]) =>
  a < b ? -1 : a > b ? 1 : 0;

/* The host re-sends equal props as a new object, its keys in any order. Keying
   on their text with sorted keys keeps a re-send from looking like a new form. */
export function descriptorKey(props: unknown): string {
  try {
    return (
      JSON.stringify(props, (_name, value: unknown) =>
        isRecord(value)
          ? Object.fromEntries(Object.entries(value).sort(byName))
          : value
      ) ?? ''
    );
  } catch {
    return '';
  }
}

/* The props without the requests they carry: asking a form to tokenize must
   not look like a new form. */
export function withoutRequests(
  props: unknown,
  requests: readonly string[]
): unknown {
  if (!isRecord(props)) return props;
  const rest = { ...props };
  for (const request of requests) delete rest[request];
  return rest;
}

/* The attempt of a request in the props; 0 when they carry no such request. */
export function attemptOf(props: unknown, request: string): number {
  const asked = isRecord(props) ? props[request] : undefined;
  const attempt = isRecord(asked) ? asked.attempt : undefined;
  return typeof attempt === 'number' && Number.isInteger(attempt) && attempt > 0
    ? attempt
    : 0;
}

function readCommon(
  raw: unknown,
  type: string
): { ok: true; record: Record<string, unknown> } | ReadFailure {
  if (!isRecord(raw)) {
    return { ok: false, message: 'The props were not an object.' };
  }
  const fail = (message: string) => ({ ok: false as const, message });

  if (raw.type !== type) {
    return fail(
      `Unsupported type ${JSON.stringify(raw.type)}; expected "${type}".`
    );
  }

  const version = raw.protocolVersion;
  if (
    typeof version !== 'number' ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    return fail('protocolVersion must be a positive integer.');
  }
  if (version !== PROTOCOL_VERSION) {
    return fail(
      `The host speaks protocol ${version}, this bundle speaks ${PROTOCOL_VERSION}. Update the SDK and its bundle together.`
    );
  }

  return { ok: true, record: raw };
}

export function readFormDescriptor(raw: unknown): ReadResult<FormDescriptor> {
  const common = readCommon(raw, SURFACE_TYPE_FORM);
  if (!common.ok) return common;
  const { record } = common;
  const fail = (message: string) => ({ ok: false as const, message });

  const hyper = record.hyper;
  if (
    !isRecord(hyper) ||
    typeof hyper.publishableKey !== 'string' ||
    hyper.publishableKey.trim() === ''
  ) {
    return fail('hyper.publishableKey must be a non-empty string.');
  }

  const hasAuthorization =
    typeof record.sdkAuthorization === 'string' &&
    record.sdkAuthorization !== '';
  if (!isRecord(record.vaultDetails) && !hasAuthorization) {
    return fail('Pass sdkAuthorization or vaultDetails.');
  }

  return { ok: true, descriptor: record as unknown as FormDescriptor };
}

export function readFieldDescriptor(raw: unknown): ReadResult<FieldDescriptor> {
  const common = readCommon(raw, SURFACE_TYPE_FIELD);
  if (!common.ok) return common;
  const { record } = common;
  const fail = (message: string) => ({ ok: false as const, message });

  if (typeof record.formTag !== 'number' || !Number.isInteger(record.formTag)) {
    return fail("formTag must be the root tag of the field's form.");
  }
  if (!isElementType(record.elementType)) {
    return fail(`Unknown elementType ${JSON.stringify(record.elementType)}.`);
  }
  return { ok: true, descriptor: record as unknown as FieldDescriptor };
}
