/* React Native writes a surface's props to the device log: in every build when
   the host sends them again to a running surface (AppRegistry.setSurfaceProps:
   `Updating props for Surface "…" with {…}`), and in a dev build when the
   surface starts (`Running "…" with {…}`). A form's props carry its
   sdkAuthorization, and a field's can carry a saved card's token. In this
   engine those two lines keep the surface's name and drop its props, as React
   Native's own release line for a start does.

   The native SDKs never send props again (a field's options change by command),
   so this holds if one ever does, or if React Native starts to. This engine is
   the SDK's own: its console is never the merchant's. */

const SURFACE_PROPS_LOG =
  /^(Running|Updating props for Surface) ("[^"]*") with /;

const REDACTING = Symbol('redactSurfaceLogs');

type Log = ((...args: unknown[]) => void) & { [REDACTING]?: true };

interface LogTarget {
  log: (...args: unknown[]) => void;
}

/* Returns how to undo it, for tests. A console it is already on is left as it is. */
export function redactSurfaceLogs(target: LogTarget = console): () => void {
  if ((target.log as Log)[REDACTING]) return () => {};
  const original = target.log;
  const log: Log = (...args: unknown[]) => {
    const [message] = args;
    const surface =
      typeof message === 'string' ? SURFACE_PROPS_LOG.exec(message) : null;
    if (surface) {
      original.call(target, `${surface[1]} ${surface[2]}`);
      return;
    }
    original.apply(target, args);
  };
  log[REDACTING] = true;
  target.log = log;
  return () => {
    if (target.log === log) target.log = original;
  };
}
