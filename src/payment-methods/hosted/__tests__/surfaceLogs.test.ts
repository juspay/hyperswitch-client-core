import { describe, it, expect, afterEach, jest } from '@jest/globals';
import { AppRegistry } from 'react-native';

import { redactSurfaceLogs } from '../surfaceLogs';

/* Stand-ins for what a form's and a field's props carry. */
const AUTHORIZATION = 'stand-in-sdk-authorization';
const SAVED_TOKEN = 'stand-in-saved-card-token';
const APP_KEY = 'SurfaceLogsTest';

type AppParameters = Parameters<typeof AppRegistry.setSurfaceProps>[1];

const appParameters: AppParameters = {
  /* Opaque to TypeScript; a number at run time. */
  rootTag: 1 as unknown as AppParameters['rootTag'],
  initialProps: {
    props: {
      sdkAuthorization: AUTHORIZATION,
      options: { savedCard: { paymentMethodToken: SAVED_TOKEN } },
    },
  },
};

AppRegistry.registerRunnable(APP_KEY, () => {});

const originalLog = console.log;
const undo: Array<() => void> = [];
afterEach(() => {
  while (undo.length) undo.pop()!();
  console.log = originalLog;
});

/* What reaches the device log, in order. */
function deviceLog() {
  const lines: unknown[][] = [];
  console.log = (...args: unknown[]) => {
    lines.push(args);
  };
  return lines;
}

describe("React Native's surface logs in the SDK's engine", () => {
  it('logs the props without the guard: what it is for', () => {
    const lines = deviceLog();
    AppRegistry.setSurfaceProps(APP_KEY, appParameters);
    expect(JSON.stringify(lines)).toContain(AUTHORIZATION);
  });

  it('keeps the surface name and drops its props when the host sends them again', () => {
    const lines = deviceLog();
    undo.push(redactSurfaceLogs());
    AppRegistry.setSurfaceProps(APP_KEY, appParameters);
    expect(lines).toEqual([[`Updating props for Surface "${APP_KEY}"`]]);
  });

  it('drops them from the start line too, which a dev build logs with the props', () => {
    const lines = deviceLog();
    undo.push(redactSurfaceLogs());
    AppRegistry.runApplication(APP_KEY, appParameters);
    expect(JSON.stringify(lines)).not.toContain(AUTHORIZATION);
    expect(JSON.stringify(lines)).not.toContain(SAVED_TOKEN);
    expect(lines).toContainEqual([`Running "${APP_KEY}"`]);
  });

  it('passes every other log through as it was', () => {
    const lines = deviceLog();
    undo.push(redactSurfaceLogs());
    const detail = { step: 1 };
    console.log('Running late', detail);
    console.log('Updating props for Surface');
    console.log(detail, 'Running "x" with {}');
    expect(lines).toEqual([
      ['Running late', detail],
      ['Updating props for Surface'],
      [detail, 'Running "x" with {}'],
    ]);
  });

  it('goes on once, however often it is installed', () => {
    const lines = deviceLog();
    undo.push(redactSurfaceLogs());
    undo.push(redactSurfaceLogs());
    AppRegistry.setSurfaceProps(APP_KEY, appParameters);
    expect(lines).toEqual([[`Updating props for Surface "${APP_KEY}"`]]);
  });

  it('is on as soon as the entry file imports the hosted module', () => {
    const lines = deviceLog();
    jest.isolateModules(() => {
      require('../index');
    });
    AppRegistry.setSurfaceProps(APP_KEY, appParameters);
    expect(JSON.stringify(lines)).not.toContain(AUTHORIZATION);
    expect(JSON.stringify(lines)).not.toContain(SAVED_TOKEN);
  });
});
