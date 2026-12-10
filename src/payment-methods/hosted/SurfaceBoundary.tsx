import { Component } from 'react';
import type { ReactNode } from 'react';

import { hostBridge } from './bridge';
import { FieldSurface } from './FieldSurface';
import type { FieldSurfaceProps } from './FieldSurface';
import { FormSurface } from './FormSurface';
import type { FormSurfaceProps } from './FormSurface';
import { FieldEvent, FormEvent } from './protocol';

interface SurfaceBoundaryProps {
  onError: () => void;
  children: ReactNode;
}

/* A render error in a Payment Methods root would otherwise reach React Native's
   fatal handler, which ends the app in a release build. The root shows nothing
   instead, and its native owner is told. Only a fixed message is sent: an
   error's own text could quote what a field held. */
export class SurfaceBoundary extends Component<
  SurfaceBoundaryProps,
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/* The roots the entry file registers: each surface inside a boundary that
   reports PM_FIELD_ERROR or PM_FORM_ERROR for its own root. */
export function FieldRoot(props: FieldSurfaceProps) {
  const { rootTag, bridge = hostBridge } = props;
  return (
    <SurfaceBoundary
      onError={() =>
        bridge.emitField(rootTag, FieldEvent.Error, {
          message: 'The card field could not be shown.',
        })
      }
    >
      <FieldSurface {...props} />
    </SurfaceBoundary>
  );
}

export function FormRoot(props: FormSurfaceProps) {
  const { rootTag, bridge = hostBridge } = props;
  return (
    <SurfaceBoundary
      onError={() =>
        bridge.emitForm(rootTag, FormEvent.Error, {
          message: 'The card form could not be shown.',
        })
      }
    >
      <FormSurface {...props} />
    </SurfaceBoundary>
  );
}
