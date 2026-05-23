/* QUARANTINED: heavy test-only mocks moved to
   ./quarantine/test-mocks/test-helpers.mocks.ts

   This file now exports lightweight stubs that throw when used in
   non-test environments. Use the quarantine copy for running tests.
*/

function _quarantined(): never {
  throw new Error("Quarantined test-only helpers. Use the quarantine copy for tests.");
}

export const getTestPluginRegistry: any = () => _quarantined();
export const resetTestPluginRegistry: any = () => _quarantined();
export const setTestPluginRegistry: any = () => _quarantined();

export const agentCommand: any = (..._args: any[]) => _quarantined();
export const cronIsolatedRun: any = (..._args: any[]) => _quarantined();
export const dispatchInboundMessageMock: any = (..._args: any[]) => _quarantined();
export const embeddedRunMock: any = {
  activeIds: new Set(),
  abortCalls: [] as unknown[],
  waitCalls: [] as unknown[],
  waitResults: new Map(),
  compactEmbeddedPiSession: (..._args: any[]) => _quarantined(),
};
export const getReplyFromConfig: any = (..._args: any[]) => _quarantined();
export const mockGetReplyFromConfigOnce: any = (..._args: any[]) => _quarantined();
export const piSdkMock: any = { enabled: false, models: [], discoverCalls: 0 };
export const runBtwSideQuestion: any = (..._args: any[]) => _quarantined();
export const sendWhatsAppMock: any = (..._args: any[]) => _quarantined();
export const sessionStoreSaveDelayMs: any = { value: 0 };
export const setTestConfigRoot: any = (..._args: any[]) => _quarantined();
export const testIsNixMode: any = { value: false };
export const testState: any = { value: {} };
export const testTailnetIPv4: any = { value: "127.0.0.1" };
export const testTailscaleWhois: any = { value: {} };

export const __QUARANTINED = true;
