import { buildChange } from '../core/CardForm';
import { coreOf } from '../core/formRegistry';
import { errorResult, messageOf } from '../core/results';
import type { CardFormInstance, TokenizeResult } from '../core/types';
import { initPaymentMethodSession } from '../session/paymentMethodSession';
import type { HostBridge } from './bridge';
import { FormEvent } from './protocol';
import type { FormDescriptor } from './protocol';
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

/* A field is its own React root, so it cannot find its form as a parent. They
   meet here, under the root tag of the form's screen: one entry per open form. */
export interface HostedForm {
  /* The form screen's root tag, which names the form. */
  readonly rootTag: number;
  readonly instance: CardFormInstance | undefined;
  /* A tokenize is under way; the form's fields keep what they show until it has finished. */
  readonly tokenizing: boolean;
}

const forms = new Map<number, HostedForm>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function subscribeForms(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getForm(rootTag: number): HostedForm | undefined {
  return forms.get(rootTag);
}

function replace(rootTag: number, next: Partial<HostedForm>): void {
  const current = forms.get(rootTag);
  if (!current) return;
  forms.set(rootTag, { ...current, ...next });
  notify();
}

/* Returns how to close the form. */
export function openForm(
  descriptor: FormDescriptor,
  rootTag: number,
  bridge: HostBridge
): () => void {
  const emit = (
    event: Parameters<HostBridge['emitForm']>[1],
    payload: object
  ) => bridge.emitForm(rootTag, event, payload);

  forms.set(rootTag, { rootTag, instance: undefined, tokenizing: false });
  notify();

  let closed = false;
  let stopWatching: (() => void) | undefined;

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
        emit(FormEvent.Error, { message: messageOf(error) });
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
          emit(FormEvent.Error, {
            message: 'The card form could not be initialised.',
          });
        }
      };
      /* Card details reach the form from its provider, not from a field report. */
      let details = core?.details;
      stopWatching = core?.subscribe(() => {
        announce();
        if (core && core.details !== details) {
          details = core.details;
          fieldChanged(rootTag, bridge);
        }
      });
      replace(rootTag, { instance });
      announce();
    },
    (error: unknown) => {
      if (!closed) emit(FormEvent.Error, { message: messageOf(error) });
    }
  );

  /* The entry is the only thing holding the form, so dropping it releases the card data. */
  return () => {
    closed = true;
    stopWatching?.();
    forms.delete(rootTag);
    notify();
  };
}

/* Tokenizes the form's card and answers the host's attempt, one turn after it
   is asked: a field's props sent just before have been rendered by then, so
   the card tokenized is the one the host last named. */
export function tokenizeForm(
  rootTag: number,
  attempt: number,
  providerData: unknown,
  bridge: HostBridge
): void {
  setTimeout(() => {
    const instance = forms.get(rootTag)?.instance;
    /* The form ended meanwhile: its host ended it, or has been told why. */
    if (!instance) return;

    replace(rootTag, { tokenizing: true });
    instance
      .tokenize(providerData)
      .catch((error: unknown): TokenizeResult =>
        errorResult(undefined, 'tokenization_failed', messageOf(error))
      )
      .then((result) => {
        replace(rootTag, { tokenizing: false });
        bridge.emitForm(rootTag, FormEvent.TokenizeResult, { attempt, result });
      });
  }, 0);
}

/* One form change per field report, however many field views there are. */
export function fieldChanged(rootTag: number, bridge: HostBridge): void {
  const form = forms.get(rootTag);
  const core = form?.instance ? coreOf(form.instance) : undefined;
  if (!form || !core) return;
  bridge.emitForm(
    rootTag,
    FormEvent.Change,
    buildChange(core.fields, core.details)
  );
}
