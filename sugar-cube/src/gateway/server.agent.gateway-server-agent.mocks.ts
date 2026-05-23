/* QUARANTINED: test-only mocks moved to
   ./quarantine/test-mocks/server.agent.gateway-server-agent.mocks.ts

   This stub prevents accidental use in production. Use the
   quarantined copy when running tests.
*/

export const registryState: any = { registry: {} };
export function setRegistry(..._args: any[]) {
  throw new Error(
    "Quarantined test-only module 'server.agent.gateway-server-agent.mocks' - not for production",
  );
}

export const __QUARANTINED = true;
