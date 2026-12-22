import { migrate } from "../src/server/migrate";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
migrate(url).then(
  (applied) => console.log(applied.length ? `applied: ${applied.join(", ")}` : "schema up to date; skill catalogue synced"),
  (e) => { console.error(e.message); process.exit(1); },
);
