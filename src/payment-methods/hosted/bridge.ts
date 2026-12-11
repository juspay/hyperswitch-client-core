import NativeHyperPaymentMethods from './NativeHyperPaymentMethods';
import type { FieldEventName, FormEventName } from './protocol';
import { toWire } from './wire';

/* How a root tells its native owner something. rootTag names the root the event is about. */
export interface HostBridge {
  emitField(rootTag: number, event: FieldEventName, payload: object): void;
  emitForm(rootTag: number, event: FormEventName, payload: object): void;
}

export const hostBridge: HostBridge = {
  emitField(rootTag, event, payload) {
    NativeHyperPaymentMethods?.emitFieldEvent(
      rootTag,
      event,
      toWire(event, payload)
    );
  },
  emitForm(rootTag, event, payload) {
    NativeHyperPaymentMethods?.emitFormEvent(
      rootTag,
      event,
      toWire(event, payload)
    );
  },
};
