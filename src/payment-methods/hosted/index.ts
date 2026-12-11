import { redactSurfaceLogs } from './surfaceLogs';

/* Before any form or field runs: React Native would otherwise log their props
   (surfaceLogs.ts). */
redactSurfaceLogs();

export { FormSurface } from './FormSurface';
export type { FormSurfaceProps } from './FormSurface';
export { FieldSurface } from './FieldSurface';
export type { FieldSurfaceProps } from './FieldSurface';
export { FieldRoot, FormRoot, SurfaceBoundary } from './SurfaceBoundary';
export {
  hyperswitchDetachedAvailable,
  registerHostedAdapters,
} from './hyperswitchDetached';
export { hostBridge } from './bridge';
export type { HostBridge } from './bridge';
export * from './protocol';
