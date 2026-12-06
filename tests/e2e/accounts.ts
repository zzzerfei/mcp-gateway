// Credentials for the E2E-only owner created by boot.ts (scripts/e2e-owner.ts).
//
// Specs that write use this account. The bootstrap owner is not shared because
// auth.spec.ts rotates its password, and the restricted account is a viewer —
// read-only by design since the control-plane capability matrix landed.

export const E2E_OWNER = {
  email: "e2e-owner@example.com",
  password: "e2e-owner-password",
};
