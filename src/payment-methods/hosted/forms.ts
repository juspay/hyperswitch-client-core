import { buildChange } from '../core/CardForm';
import { coreOf } from '../core/formRegistry';
import { createFieldOwners } from '../core/fieldOwners';
import type { FieldOwners } from '../core/fieldOwners';
import { messageOf } from '../core/results';
import type {
  CardFormInstance,
  ElementType,
  FieldHandle,
  FormId,
} from '../core/types';
import { initPaymentMethodSession } from '../session/paymentMethodSession';
import type { HostBridge } from './bridge';
import { FormEvent } from './protocol';
import type { FieldUpdate, FormDescriptor } from './protocol';
import type { HyperswitchConfiguration } from '../session/config';

/* `environment` picks the API host, as the merchant docs say: PROD unless the app
   names SANDBOX or INTEG (iOS leaves it unset by default, Android names PROD).
   The publishable key is not consulted: a sandbox key with PROD goes to the live
   host and is refused there, as the docs' host table implies. */
export function withEnvironment(
  hyper: HyperswitchConfiguration
): HyperswitchConfiguration {
  return { ...hyper, environment: hyper.environment ?? 'PROD' };
}

/* Every field view is its own React root, so a field cannot find its form by
   being its child. They meet here instead: one entry per open form, in this
   engine's memory, which no merchant code can reach. */

type FieldHandleGetter = () => FieldHandle | null;
/* Resolves once the update is on screen: rendered, with the field's effects run. */
type FieldUpdater = (update: FieldUpdate) => Promise<void>;

export interface HostedForm {
  readonly formId: FormId;
  /* The form screen's. Everything about the form is reported to it. */
  readonly rootTag: number;
  readonly instance: CardFormInstance | undefined;
  readonly failed: boolean;
  /* Carried across versions of the entry: a field coming or going is not a
     reason to re-render its siblings. */
  readonly fields: Partial<Record<ElementType, FieldHandleGetter>>;
  /* How each mounted field takes new options from the host (the "update" command). */
  readonly updaters: Partial<Record<ElementType, FieldUpdater>>;
}

const forms = new Map<FormId, HostedForm>();
const fieldOwners = new Map<
  FormId,
  {
    handles: FieldOwners<FieldHandleGetter>;
    updaters: FieldOwners<FieldUpdater>;
  }
>();
function ownersOf(formId: FormId) {
  let owners = fieldOwners.get(formId);
  if (!owners) {
    owners = { handles: createFieldOwners(), updaters: createFieldOwners() };
    fieldOwners.set(formId, owners);
  }
  return owners;
}
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function subscribeForms(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getForm(formId: FormId): HostedForm | undefined {
  return forms.get(formId);
}

function replace(formId: FormId, next: Partial<HostedForm>): void {
  const current = forms.get(formId);
  if (!current) return;
  forms.set(formId, { ...current, ...next });
  notify();
}

/* Returns how to close the form, or null when this caller does not own it
   because another screen already opened that id. */
export function openForm(
  descriptor: FormDescriptor,
  rootTag: number,
  bridge: HostBridge
): (() => void) | null {
  const { formId } = descriptor;
  const emit = (
    event: Parameters<HostBridge['emitForm']>[1],
    payload: object
  ) => bridge.emitForm(rootTag, event, payload);

  if (forms.has(formId)) {
    emit(FormEvent.Error, { message: `Form "${formId}" is already open.` });
    return null;
  }

  forms.set(formId, {
    formId,
    rootTag,
    instance: undefined,
    failed: false,
    fields: {},
    updaters: {},
  });
  notify();

  let closed = false;
  let stopWatching: (() => void) | undefined;

  const failWith = (message: string) => {
    replace(formId, { failed: true });
    emit(FormEvent.Error, { message });
  };

  initPaymentMethodSession(withEnvironment(descriptor.hyper), {
    sdkAuthorization: descriptor.sdkAuthorization,
    vaultDetails: descriptor.vaultDetails,
  }).then(
    (session) => {
      if (closed) return;

      let instance: CardFormInstance;
      try {
        instance = session.createCardForm({
          appearance: descriptor.appearance,
          locale: descriptor.locale,
          readyTimeoutMs: descriptor.readyTimeoutMs,
        });
      } catch (error) {
        failWith(messageOf(error));
        return;
      }

      const core = coreOf(instance);
      let announced = false;
      const announce = () => {
        if (announced || !core) return;
        if (core.status === 'ready') {
          announced = true;
          emit(FormEvent.Ready, { elementType: 'cardForm' });
        } else if (core.status === 'error') {
          announced = true;
          failWith('The card form could not be initialised.');
        }
      };
      /* Card details (bin, last four) reach the form from its provider, not
         from a field report, so they are their own reason to tell the host. */
      let details = core?.details;
      stopWatching = core?.subscribe(() => {
        announce();
        if (core && core.details !== details) {
          details = core.details;
          fieldChanged(formId, bridge);
        }
      });
      replace(formId, { instance });
      announce();
    },
    (error: unknown) => {
      if (!closed) failWith(messageOf(error));
    }
  );

  /* Closing is what ends the card data's life: the entry is the only thing
     holding the form, so dropping it releases the collector with it. */
  return () => {
    closed = true;
    stopWatching?.();
    forms.delete(formId);
    fieldOwners.delete(formId);
    notify();
  };
}

export function attachField(
  formId: FormId,
  elementType: ElementType,
  handle: FieldHandleGetter,
  update?: FieldUpdater
): () => void {
  const form = forms.get(formId);
  if (!form) return () => {};
  /* Each field view owns its entries (the handle getter is its own), so when one
     of two fields of a type goes, the other one takes commands and updates again. */
  const owners = ownersOf(formId);
  form.fields[elementType] = owners.handles.set(elementType, handle, handle);
  if (update) {
    form.updaters[elementType] = owners.updaters.set(
      elementType,
      handle,
      update
    );
  }
  return () => {
    const handleStays = owners.handles.remove(elementType, handle);
    if (handleStays) form.fields[elementType] = handleStays;
    else delete form.fields[elementType];
    if (update) {
      const updaterStays = owners.updaters.remove(elementType, handle);
      if (updaterStays) form.updaters[elementType] = updaterStays;
      else delete form.updaters[elementType];
    }
  };
}

/* One form change per field report, as <CardForm> gives in-process callers.
   It comes from the form, so the host hears it once however many field views
   there are. */
export function fieldChanged(formId: FormId, bridge: HostBridge): void {
  const form = forms.get(formId);
  const core = form?.instance ? coreOf(form.instance) : undefined;
  if (!form || !core) return;
  bridge.emitForm(
    form.rootTag,
    FormEvent.Change,
    buildChange(core.fields, core.details)
  );
}
