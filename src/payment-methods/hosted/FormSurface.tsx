import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

import { coreOf } from '../core/formRegistry';
import { hostBridge } from './bridge';
import type { HostBridge } from './bridge';
import {
  attemptOf,
  descriptorKey,
  readFormDescriptor,
  withoutRequests,
} from './descriptor';
import { getForm, openForm, subscribeForms, tokenizeForm } from './forms';
import { FORM_REQUESTS, FormEvent } from './protocol';

export interface FormSurfaceProps {
  props?: unknown;
  rootTag: number;
  bridge?: HostBridge;
}

const NO_STORE = () => () => {};
const NO_SNAPSHOT = () => undefined;

/* Draws nothing. The form lives exactly as long as this screen does. */
export function FormSurface({
  props,
  rootTag,
  bridge = hostBridge,
}: FormSurfaceProps) {
  const key = descriptorKey(withoutRequests(props, FORM_REQUESTS));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key is the form's props by value
  const parsed = useMemo(() => readFormDescriptor(props), [key]);

  useEffect(() => {
    if (!parsed.ok) {
      bridge.emitForm(rootTag, FormEvent.Error, { message: parsed.message });
      return undefined;
    }
    return openForm(parsed.descriptor, rootTag, bridge);
  }, [parsed, rootTag, bridge]);

  const form = useSyncExternalStore(subscribeForms, () => getForm(rootTag));
  const instance = form?.instance;

  /* The host asks for a tokenize by naming a new attempt in the props. One asked
     for while the form is still opening runs as soon as there is a form. */
  const attempt = attemptOf(props, 'tokenize');
  const asked = useRef(0);
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    if (!instance || attempt <= asked.current) return;
    asked.current = attempt;
    const request = (
      latest.current as { tokenize?: { providerData?: unknown } }
    ).tokenize;
    tokenizeForm(rootTag, attempt, request?.providerData, bridge);
  }, [instance, attempt, rootTag, bridge]);

  const core = instance ? coreOf(instance) : undefined;
  const collector = useSyncExternalStore(
    core ? core.subscribe : NO_STORE,
    core ? () => core.collector : NO_SNAPSHOT
  );

  /* Some vaults only work while something of theirs is mounted (the Hyperswitch
     vault's tokenizer is one). */
  const DetachedHost = core?.adapter.DetachedHost;
  if (!DetachedHost || collector === undefined) return null;
  return <DetachedHost collector={collector} />;
}
