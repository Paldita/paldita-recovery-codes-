/* QUARANTINED: test-only mocks
   The original implementation has been moved to
   ./quarantine/test-mocks/gateway-connection.test-mocks.ts

   These stubs throw when used to avoid accidental inclusion
   of test-only logic in production builds. To run tests,
   import the quarantined copy or set up your test environment
   to reference the quarantine folder.
*/

function _quarantined(): never {
  throw new Error(
    "Test-only mock 'gateway-connection.test-mocks' is quarantined. Use the quarantine copy for testing.",
  );
}

export const loadConfigMock: any = _quarantined as any;
export const resolveGatewayPortMock: any = _quarantined as any;
export const resolveStateDirMock: any = _quarantined as any;
export const resolveConfigPathMock: any = _quarantined as any;
export const pickPrimaryTailnetIPv4Mock: any = _quarantined as any;
export const pickPrimaryLanIPv4Mock: any = _quarantined as any;
export const isLoopbackHostMock: any = _quarantined as any;
export const isSecureWebSocketUrlMock: any = _quarantined as any;
