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

import type { ElementType, FieldHandle } from '../core/types';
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
  applyFieldUpdate,
  descriptorKey,
  readFieldDescriptor,
} from './descriptor';
import { attachField, fieldChanged, getForm, subscribeForms } from './forms';
import { FieldEvent } from './protocol';
import type { FieldUpdate } from './protocol';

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
  const key = descriptorKey(props);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key is props by value
  const parsed = useMemo(() => readFieldDescriptor(props), [key]);

  const emit = useCallback(
    (event: Parameters<HostBridge['emitField']>[1], payload: object) =>
      bridge.emitField(rootTag, event, payload),
    [bridge, rootTag]
  );

  const invalid = parsed.ok ? null : parsed.message;
  useEffect(() => {
    if (invalid !== null) emit(FieldEvent.Error, { message: invalid });
  }, [invalid, emit]);

  const formId = parsed.ok ? parsed.descriptor.formId : undefined;
  const elementType = parsed.ok ? parsed.descriptor.elementType : undefined;

  /* Until the form screen has opened the form there is nothing to bind to;
     the field draws once it appears, in whichever order the host started them. */
  const form = useSyncExternalStore(subscribeForms, () =>
    formId === undefined ? undefined : getForm(formId)
  );
  const instance = form?.instance;

  const handle = useRef<FieldHandle | null>(null);

  /* Options the host changed after the field started. They arrive as a command,
     not as new props: React Native logs every props update, release builds
     included, and these can carry a saved card's token. */
  const [updates, setUpdates] = useState<FieldUpdate>({});
  useEffect(() => setUpdates({}), [key]);

  /* Who waits for an update to be on screen (a tokenize sent after it does).
     This effect runs after the render that shows the update, and after every
     effect of the field below it, since React runs a child's effects before
     its parent's: the vault takes a saved card into its form in one. */
  const applied = useRef<Array<() => void>>([]);
  useEffect(() => {
    applied.current.splice(0).forEach((resolve) => resolve());
  }, [updates]);
  useEffect(() => {
    const waiting = applied;
    return () => waiting.current.splice(0).forEach((resolve) => resolve());
  }, []);
  useEffect(() => {
    if (!instance || formId === undefined || elementType === undefined) {
      return undefined;
    }
    return attachField(
      formId,
      elementType,
      () => handle.current,
      (update) =>
        new Promise<void>((resolve) => {
          applied.current.push(resolve);
          /* Always a new object, so the field renders and the effect above runs. */
          setUpdates((current) => ({ ...applyFieldUpdate(current, update) }));
        })
    );
  }, [instance, formId, elementType]);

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

  if (!parsed.ok || !instance) return null;

  const {
    formId: ownFormId,
    elementType: ownElementType,
    ...withEnvelope
  } = parsed.descriptor;
  /* The descriptor's envelope (its type and protocol version) is not an option of the field. */
  const initial: Partial<typeof withEnvelope> = { ...withEnvelope };
  delete initial.type;
  delete initial.protocolVersion;
  const options = applyFieldUpdate(initial, updates);
  const Field = FIELD[ownElementType];

  return (
    <View onLayout={onLayout}>
      <Field
        {...options}
        ref={handle}
        form={instance}
        onReady={(event) => emit(FieldEvent.Ready, event)}
        onFocus={(event) => emit(FieldEvent.Focus, event)}
        onBlur={(event) => emit(FieldEvent.Blur, event)}
        onChange={(change) => {
          emit(FieldEvent.Change, change);
          fieldChanged(ownFormId, bridge);
        }}
      />
    </View>
  );
}
