import { redactSurfaceLogs } from './surfaceLogs';

/* Before any form or field runs: React Native would log their props, which
   carry the form's sdkAuthorization and saved cards' tokens (surfaceLogs.ts).
   The entry file imports this module, in the SDK's own engine only. */
redactSurfaceLogs();

export { FormSurface } from './FormSurface';
export type { FormSurfaceProps } from './FormSurface';
export { FieldSurface } from './FieldSurface';
export type { FieldSurfaceProps } from './FieldSurface';
export { FieldRoot, FormRoot, SurfaceBoundary } from './SurfaceBoundary';
export { startCommands } from './commands';
export {
  hyperswitchDetachedAvailable,
  registerHostedAdapters,
} from './hyperswitchDetached';
export { hostBridge } from './bridge';
export type { HostBridge, RawCommand } from './bridge';
export * from './protocol';
