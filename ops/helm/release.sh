# Shared by the local lab and the ARM node installer.
prepare() {
  k create namespace "${1:-careflow-helm}" --dry-run=client -o yaml | k apply -f -
  local name found volume key mfa
  for name in careflow-db-owner careflow-app-keys; do
    found=$(k get secret "$name" --ignore-not-found -o name)
    [[ -z $found ]] || continue
    volume=$(k get pvc data-careflow-postgres-0 --ignore-not-found -o name)
    [[ -z $volume ]] || fail "Restore missing $name before reconnecting to the existing volume."
    key=$(openssl rand -hex 32)
    if [[ $name == careflow-db-owner ]]; then
      echo "password=$key"
    else
      mfa=$(openssl rand -hex 32)
      printf 'DB_PASSWORD=%s\nCAREFLOW_MFA_KEY=%s\n' "$key" "$mfa"
    fi | k create secret generic "$name" --from-env-file=/dev/stdin
  done
}
check() {
  h test careflow --timeout 2m
  k exec deployment/careflow-backend -- node --input-type=module -e '
    import {pool} from "./dist/config/db.js";
    import assert from "node:assert/strict";
    assert.equal((await pool.query("select current_user")).rows[0].current_user,"careflow_app");
    await pool.query("select 1 from patients, handover_notes limit 0");
    await pool.end();'
}
