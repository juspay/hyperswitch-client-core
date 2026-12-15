import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { ForwardRefExoticComponent, RefAttributes } from 'react';
import { View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';

import type { CardFormInstance, ElementType, FieldHandle } from '../core/types';
import {
  CardCVCField,
  CardExpiryField,
  CardNumberField,
  CardholderNameField,
} from '../fields';
import type { CardCVCFieldProps } from '../fields';
import { hostBridge } from './bridge';
import type { HostBridge } from './bridge';
import {
  attemptOf,
  descriptorKey,
  readFieldDescriptor,
  withoutRequests,
} from './descriptor';
import { fieldChanged, getForm, subscribeForms } from './forms';
import { FIELD_REQUESTS, FieldEvent } from './protocol';

export interface FieldSurfaceProps {
  props?: unknown;
  rootTag: number;
  bridge?: HostBridge;
}

/* testID is not a public field prop; it rides through to the provider field. */
type SlotProps = CardCVCFieldProps & { testID?: string };
type SlotComponent = ForwardRefExoticComponent<
  SlotProps & RefAttributes<FieldHandle>
>;

const FIELD: Record<ElementType, SlotComponent> = {
  cardNumber: CardNumberField as SlotComponent,
  cardExpiry: CardExpiryField as SlotComponent,
  cardCvc: CardCVCField as SlotComponent,
  cardholderName: CardholderNameField as SlotComponent,
};

export function FieldSurface({
  props,
  rootTag,
  bridge = hostBridge,
}: FieldSurfaceProps) {
  /* The host sends the props again to change the field's options, or to ask
     something of it. A request is read apart from the options. */
  const options = withoutRequests(props, FIELD_REQUESTS);
  const key = descriptorKey(options);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key is the field's options by value
  const parsed = useMemo(() => readFieldDescriptor(options), [key]);

  const emit = useCallback(
    (event: Parameters<HostBridge['emitField']>[1], payload: object) =>
      bridge.emitField(rootTag, event, payload),
    [bridge, rootTag]
  );

  /* What the field shows. While its form tokenizes it keeps showing what the
     request was made for; props sent meanwhile are shown once it has finished. */
  const [shown, setShown] = useState(parsed);
  const formTag = shown.ok ? shown.descriptor.formTag : undefined;

  /* Until the form screen has opened the form there is nothing to bind to. */
  const form = useSyncExternalStore(subscribeForms, () =>
    formTag === undefined ? undefined : getForm(formTag)
  );
  const instance = form?.instance;
  if (shown !== parsed && !form?.tokenizing) setShown(parsed);

  const invalid = shown.ok ? null : shown.message;
  useEffect(() => {
    if (invalid !== null) emit(FieldEvent.Error, { message: invalid });
  }, [invalid, emit]);

  const handle = useRef<FieldHandle | null>(null);

  /* The form whose field has said it is ready: only then can it be focused, blurred or cleared. */
  const [readyIn, setReadyIn] = useState<CardFormInstance>();
  const ready = instance !== undefined && readyIn === instance;

  /* The requests the field has not run yet, in the order asked. */
  const focus = attemptOf(props, 'focus');
  const blur = attemptOf(props, 'blur');
  const clear = attemptOf(props, 'clear');
  const ran = useRef(0);
  useEffect(() => {
    if (!ready) return;
    const asked = { focus, blur, clear };
    FIELD_REQUESTS.filter((request) => asked[request] > ran.current)
      .sort((a, b) => asked[a] - asked[b])
      .forEach((request) => handle.current?.[request]());
    ran.current = Math.max(ran.current, focus, blur, clear);
  }, [ready, focus, blur, clear]);

  const lastHeight = useRef(-1);
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      const rounded = Math.ceil(height);
      if (rounded === lastHeight.current) return;
      lastHeight.current = rounded;
      emit(FieldEvent.Layout, { width: Math.ceil(width), height: rounded });
    },
    [emit]
  );

  /* A field that stops drawing takes no room: its view is told so. */
  const drawn = shown.ok && instance !== undefined;
  useEffect(() => {
    if (drawn || lastHeight.current <= 0) return;
    lastHeight.current = 0;
    emit(FieldEvent.Layout, { width: 0, height: 0 });
  }, [drawn, emit]);

  if (!shown.ok || !instance) return null;

  const {
    formTag: ownFormTag,
    elementType: ownElementType,
    ...withEnvelope
  } = shown.descriptor;
  /* The descriptor's envelope (its type and protocol version) is not an option of the field. */
  const fieldOptions: Partial<typeof withEnvelope> = { ...withEnvelope };
  delete fieldOptions.type;
  delete fieldOptions.protocolVersion;
  const Field = FIELD[ownElementType];

  return (
    <View onLayout={onLayout}>
      <Field
        {...fieldOptions}
        ref={handle}
        form={instance}
        onReady={(event) => {
          setReadyIn(instance);
          emit(FieldEvent.Ready, event);
        }}
        onFocus={(event) => emit(FieldEvent.Focus, event)}
        onBlur={(event) => emit(FieldEvent.Blur, event)}
        onChange={(change) => {
          emit(FieldEvent.Change, change);
          fieldChanged(ownFormTag, bridge);
        }}
      />
    </View>
  );
}
