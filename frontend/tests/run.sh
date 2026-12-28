#!/bin/sh
# Disposable, isolated PostgreSQL schema and Docker services for role tests.
set -eu
cd "$(dirname "$0")/../.."
schema="cfui$(date +%s)$$"
sql() {
  docker compose exec -T db sh -c 'psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
}
echo "CREATE SCHEMA $schema;" | sql
export CAREFLOW_TEST_CODES="$(mktemp -d)"
cleanup() {
  node -e 'const fs=require("node:fs"),dir=process.env.CAREFLOW_TEST_CODES;for(const name of ["admin","owner","manager"])if(fs.existsSync(dir+"/"+name))fs.unlinkSync(dir+"/"+name);fs.rmdirSync(dir)'
  docker stop -t 2 "$schema-mail" "$schema-ui" "$schema-api" >/dev/null 2>&1 || true
  echo "SET client_min_messages=warning; DROP SCHEMA $schema CASCADE;" | sql
}
trap cleanup EXIT
{
  echo "SET search_path TO $schema;"
  cat Database/careflow_schema.sql Database/seeds/demo_data.sql
} | sql
docker compose run --rm -d --no-deps --name "$schema-mail" -p 127.0.0.1:0:8025 mailpit
export MAIL_TEST_URL="http://$(docker port "$schema-mail" 8025/tcp)"
docker compose run --rm -d --no-deps --name "$schema-api" -e SMTP_HOST="$schema-mail" -e SMTP_PORT=1025 -e SMTP_USER= -e SMTP_PASSWORD= -e CAREFLOW_WEB_URL=http://localhost:3311 -e PGOPTIONS="--search_path=$schema" -e BACKEND_PORT=4000 backend node --import tsx src/index.ts
export CAREFLOW_TEST_PASSWORD=$(node -p 'crypto.randomUUID()')
docker exec -i -e CAREFLOW_TEST_PASSWORD "$schema-api" node --import tsx --input-type=module <<'JS'
import {pool} from "./src/config/db.ts";
import {bootstrap} from "./src/admin/bootstrap.ts";
import {setTimeout as wait} from "node:timers/promises";
for(let i=0;i<30;i++){
  if(await fetch("http://localhost:4000/api/health").catch(()=>null))break;
  await wait(300);
}
for(const role of ["admin","hca","nurse","pending"]){
  const response=await fetch("http://localhost:4000/api/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:role+"@staff.test",first:role,last:"Tester",role:role==="nurse"?"nurse":"hca",password:process.env.CAREFLOW_TEST_PASSWORD})});
  if(response.status!==202)throw Error("Test signup failed");
}
const schema=(await pool.query("select current_schema() as name")).rows[0].name;
if(!/^cfui[0-9]+$/.test(schema))throw Error("Not a test schema");
await bootstrap("Test","Owner","owner@staff.test",process.env.CAREFLOW_TEST_PASSWORD);
await pool.query("UPDATE users SET role='admin',is_active=true WHERE email='admin@staff.test'");
await pool.query("UPDATE users SET is_active=true,ward_id=(select id from wards where name='Demo Ward 3') WHERE email IN ('hca@staff.test','nurse@staff.test')");
await pool.end();
JS
modules=$(docker inspect "$(docker compose ps -q frontend)" --format '{{range .Mounts}}{{if eq .Destination "/app/node_modules"}}{{.Name}}{{end}}{{end}}')
test -n "$modules"
docker compose run --rm -d --no-deps --name "$schema-ui" -v "$modules:/app/node_modules:ro" -v /app/.next -p 127.0.0.1:3311:3000 -e CAREFLOW_API_URL="http://$schema-api:4000" frontend
export CAREFLOW_TEST_URL=http://localhost:3311
cd frontend
for attempt in $(seq 1 40); do
  if curl -fs "$CAREFLOW_TEST_URL/login" >/dev/null; then break; fi
  sleep 1
done
node_modules/.bin/playwright test "$@"
