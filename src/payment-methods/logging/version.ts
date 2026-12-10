import packageJson from '../../../package.json';

/* The version every log carries: client-core's own, the version of the bundle that runs this
   code, as the payment sheet's logs carry it (clientCoreVersion). The native SDKs pass no
   version of their own to this bundle. */
export const SDK_VERSION: string = packageJson.version;
