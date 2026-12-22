import pg from "pg";
import { migrate } from "../../src/server/migrate";

/** Reset the test database to an empty public schema, then migrate. Refuses any database whose name does not end in _test. */
export default async function setup() {
  const url = process.env.DATABASE_URL_TEST ?? "postgres://mathquest:mathquest@localhost:5433/mathquest_test";
  if (!/_test(\?|$)/.test(new URL(url).pathname + "")) throw new Error("integration tests require a *_test database");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await c.end();
  await migrate(url);
}
