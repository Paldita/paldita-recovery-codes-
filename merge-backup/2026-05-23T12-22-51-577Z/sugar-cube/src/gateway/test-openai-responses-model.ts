/* QUARANTINED: test-only helper moved to
   ./quarantine/test-mocks/test-openai-responses-model.ts

   Using a stub here prevents the accidental inclusion of
   test fixtures in production builds.
*/

export function buildMockOpenAiResponsesProvider(..._args: any[]) {
  throw new Error(
    "Quarantined test-only helper 'test-openai-responses-model' - use the quarantined copy for tests",
  );
}
