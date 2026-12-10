import { createFormSession } from './formSession';
import type { FormSession } from './formSession';
import { mountedField, savedCardOf, withSavedCard } from './savedCard';
import type { MountedField, MountedFields } from './savedCard';
import { createFieldOwners, SOLE_OWNER } from './fieldOwners';
import { checkConfiguration } from './savedCard';
import { tokenizedCardOf } from './results';
import type { ProviderAdapter } from './ProviderAdapter';
import type { FormLog } from '../logging/formLog';
import type {
  Appearance,
  CardDetails,
  ElementType,
  FieldChange,
  FieldOptions,
  FormStatus,
  TokenizeResult,
  VaultType,
} from './types';

export interface FormCore {
  readonly vaultType: VaultType;
  readonly adapter: ProviderAdapter;
  readonly appearances: readonly Appearance[];
  readonly unstyled?: boolean;
  collector: unknown | undefined;
  status: FormStatus;
  readonly session: FormSession;
  readonly fields: Partial<Record<ElementType, FieldChange>>;
  readonly mounted: MountedFields;
  details: Partial<CardDetails>;
  /* The form's logs; absent outside a session. */
  readonly log?: FormLog;
  subscribe(listener: () => void): () => void;
  notify(): void;
  registerField(
    elementType: ElementType,
    options?: FieldOptions,
    owner?: object
  ): void;
  forgetField(elementType: ElementType, owner?: object): void;
  /* `owner` as for registerField: a field of the type that stays keeps its own
     last report when another one goes. */
  reportChange(change: FieldChange, owner?: object): void;
  tokenize(providerData?: unknown): Promise<TokenizeResult>;
}

export function createFormCore(
  adapter: ProviderAdapter,
  appearances: readonly Appearance[],
  readyTimeoutMs?: number,
  log?: FormLog
): FormCore {
  const listeners = new Set<() => void>();
  const session = createFormSession(
    adapter,
    readyTimeoutMs !== undefined ? { readyTimeoutMs } : {}
  );

  /* Which field of each type the form goes by (core/fieldOwners.ts). */
  const owners = createFieldOwners<MountedField>();
  /* Each field's last report, under the same owners. */
  const reports = createFieldOwners<FieldChange>();

  const core: FormCore = {
    vaultType: adapter.vaultType,
    adapter,
    appearances,
    collector: undefined,
    status: 'initializing',
    session,
    fields: {},
    mounted: {},
    details: {},
    ...(log ? { log } : {}),

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    notify() {
      listeners.forEach((listener) => listener());
    },
    registerField(elementType, options, owner = SOLE_OWNER) {
      core.mounted[elementType] = owners.set(
        elementType,
        owner,
        mountedField(elementType, options)
      );
    },
    forgetField(elementType, owner = SOLE_OWNER) {
      /* The field that goes takes only its own report: one of the type that stays
         keeps its last report, so the form's next change still counts it. */
      const reportStays = reports.remove(elementType, owner);
      if (reportStays) core.fields[elementType] = reportStays;
      else delete core.fields[elementType];
      const stays = owners.remove(elementType, owner);
      if (stays) core.mounted[elementType] = stays;
      else delete core.mounted[elementType];
    },
    reportChange(change, owner = SOLE_OWNER) {
      reports.set(change.elementType, owner, change);
      core.fields[change.elementType] = change;
    },

    async tokenize(providerData?: unknown) {
      const run = async (): Promise<TokenizeResult> => {
        const problem = checkConfiguration(core.vaultType, core.mounted);
        if (problem) return problem;

        const result = await session.tokenize(providerData);
        core.status = session.status;
        core.notify();
        if (result.status !== 'success') return result;

        const card = tokenizedCardOf(core.details);
        return withSavedCard(
          card ? { ...result, card } : result,
          savedCardOf(core.mounted)
        );
      };
      return log ? log.tokenize(core.vaultType, adapter, run) : run();
    },
  };

  return core;
}
