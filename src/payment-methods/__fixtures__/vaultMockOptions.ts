/*
 * The options for a test's jest.mock of the Hyperswitch vault. Jest keeps, for each worker, which
 * file a module name resolved to, across test files. Once a file has loaded the real vault (the
 * hosted tests do, where it is installed), a later virtual mock of it is never used: the adapter's
 * require still finds the real file. So the vault is mocked as the real module wherever it resolves
 * (client-core, or this package with the vault installed), and as a virtual one only where it does
 * not, since the vault is an optional peer here.
 */
export function vaultMockOptions(): { virtual: boolean } {
  try {
    require.resolve('@juspay-tech/react-native-hyperswitch-vault');
    return { virtual: false };
  } catch {
    return { virtual: true };
  }
}
