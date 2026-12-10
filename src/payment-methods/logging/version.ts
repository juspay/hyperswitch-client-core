/* The version every log carries: this package's own. It is written here rather than read from
   package.json, so that this code reads the same wherever it is copied: client-core copies this
   folder into its src/payment-methods for the native Payment Methods SDK, which has no package.json
   of this package. logger.test.ts fails when this and package.json differ, so bump both together. */
export const SDK_VERSION: string = '1.0.7';
