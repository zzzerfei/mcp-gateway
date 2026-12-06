// Injection token for the runtime state seam. Business code must depend on
// this token, never on the concrete Map-based implementation.
export const GOVERNANCE_STATE = Symbol("GOVERNANCE_STATE");
