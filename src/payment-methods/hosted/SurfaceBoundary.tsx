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
   instead, and its native owner is told, with a fixed message: an error's own
   text could quote what a field held. That keeps the text out of what the native
   SDK and the app receive, not out of the device log: React Native still prints
   a caught render error, its text included, as it does in any app. */
export class SurfaceBoundary extends Component<
  SurfaceBoundaryProps,
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    /* React treats an error thrown here as uncaught, which would end the app
       after all. The root already shows nothing; a report that fails is dropped. */
    try {
      this.props.onError();
    } catch {
      /* Nothing more to do. */
    }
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
