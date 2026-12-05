// A D1 binding whose every query rejects — for the "database is down" branch.
//
// Injected as environment (the binding), not as the answer under test: the
// health check still has to issue its own query and interpret the failure.

export function brokenD1(): D1Database {
  const fail = () => {
    throw new Error("D1_ERROR: simulated outage");
  };
  return {
    prepare: fail,
    batch: fail,
    exec: fail,
    dump: fail,
    withSession: fail,
  } as unknown as D1Database;
}
