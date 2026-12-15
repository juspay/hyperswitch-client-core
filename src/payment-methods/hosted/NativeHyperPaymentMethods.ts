/*
 * The native Payment Methods SDK's module, as this code sees it. A copy of client-core's
 * src/specs/NativeHyperPaymentMethods.ts, which is the one codegen reads there (codegenConfig
 * jsSrcsDir: src/specs); this one is never given to codegen, here or there. The module is found by
 * its name, so both reach the same native module. nativeSpec.test.ts fails in client-core when the
 * two differ. This package has no codegenConfig, so apps never build it.
 */
import type { TurboModule, CodegenTypes } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type CommandEvent = {
  rootTag: CodegenTypes.Int32;
  formId: string;
  commandId: string;
  name: string;
  elementType?: string;
  providerData?: string;
  /* JSON, for the field "update" command. */
  options?: string;
};

export interface Spec extends TurboModule {
  emitFieldEvent(
    rootTag: CodegenTypes.Int32,
    eventName: string,
    payload: CodegenTypes.UnsafeObject
  ): void;
  emitFormEvent(
    rootTag: CodegenTypes.Int32,
    eventName: string,
    payload: CodegenTypes.UnsafeObject
  ): void;

  readonly onCommand: CodegenTypes.EventEmitter<CommandEvent>;
}

export default TurboModuleRegistry.get<Spec>('HyperPaymentMethodsModule');
