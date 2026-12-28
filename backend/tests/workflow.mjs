import { recoverOwner } from "../src/admin/owner-recovery.ts";
import { TOTP } from "otpauth";
import { bootstrap } from "../src/admin/bootstrap.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { app } from "../src/app.ts";
import { pool } from "../src/config/db.ts";

test("registration, ward permissions, patient workflow and revocation", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    await pool.end();
  });
  await once(server, "listening");
  const schema = (await pool.query("SELECT current_schema() AS name")).rows[0]
    .name;
  assert.match(schema, /^cf_check_[0-9]+$/);
  const base = "http://127.0.0.1:" + server.address().port + "/api";
  async function call(
    path,
    status,
    token,
    body,
    method = body ? "POST" : "GET",
  ) {
    const res = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    const output = await res.text();
    assert.equal(res.status, status, path + " " + output);
    return output.startsWith("{") ? JSON.parse(output) : null;
  }
  const password = randomUUID();
  const suffix = randomUUID();
  async function register(role) {
    const email = role + suffix + "@example.test";
    await call("/signup", 202, null, {
      email,
      password,
      role,
      first: "Demo",
      last: "Test",
    });
    return { email, password };
  }
  const ownerEmail = "owner" + suffix + "@example.test";
  const results = await Promise.allSettled(
    [1, 2].map(() => bootstrap("Initial", "Owner", ownerEmail, password)),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(
    bootstrap("Second", "Owner", "another@example.test", password),
    /already been completed/,
  );
  async function enroll(email) {
    const { challenge, setup, token } = await call("/login", 202, null, {
      email,
      password,
    });
    assert.equal(token, undefined);
    await call("/login", 401, null, { challenge, factor: "invalid" });
    const factor = new TOTP({ secret: setup }).generate();
    const result = await call("/login", 200, null, { challenge, factor });
    assert.equal(result.codes.length, 10);
    await call("/login", 401, null, { challenge, factor });
    const retry = await call("/login", 202, null, { email, password });
    assert.equal(retry.setup, undefined);
    await call("/login", 401, null, { challenge: retry.challenge, factor });
    return result;
  }
  const ownerLogin = await enroll(ownerEmail);
  const owner = ownerLogin.token;
  await call("/account/forgot-password", 202, null, { email: ownerEmail });
  const ownerId = (await call("/me", 200, owner)).id;
  await call("/signup", 400, null, {
    first: "Test",
    last: "Test",
    role: "super_admin",
    email: "test@example.test",
    password,
  });
  await call("/ward", 403, owner);
  await call("/super-admin/status", 409, owner, { id: ownerId, active: false });
  const email = "admin" + suffix + "@example.test";
  const details = { first: "Account", last: "Manager", email, password };
  const old = await call("/super-admin/invite", 201, owner, { email });
  const pending = await call("/super-admin", 200, owner);
  assert.equal(pending.invites.length, 1);
  await call("/super-admin/revoke", 204, owner, { id: pending.invites[0].id });
  await call("/admin-invitation", 400, null, { ...details, code: old.code });
  const { code } = await call("/super-admin/invite", 201, owner, { email });
  await call("/admin-invitation", 400, null, {
    ...details,
    email: "wrong@example.test",
    code,
  });
  await call("/admin-invitation", 201, null, { ...details, code });
  await call("/admin-invitation", 400, null, { ...details, code });
  const adminLogin = await enroll(email);
  const session = adminLogin.token;
  await call("/super-admin", 403, session);
  const adminId = (await call("/me", 200, session)).id;
  await call("/super-admin/status", 204, owner, { id: adminId, active: false });
  await call("/me", 401, session);
  await call("/super-admin/status", 204, owner, { id: adminId, active: true });
  assert.equal((await call("/super-admin", 200, owner)).events.length, 7);
  assert.equal(
    (
      await pool.query("SELECT 1 FROM password_reset_tokens WHERE user_id=$1", [
        ownerId,
      ])
    ).rowCount,
    0,
  );
  for (const id of [ownerId, adminId]) {
    const link = randomUUID().replaceAll("-", "").repeat(2);
    await pool.query(
      "INSERT INTO password_reset_tokens(user_id,token_hash) VALUES($1,encode(sha256($2::bytea),'hex'))",
      [id, link],
    );
    const payload = { code: link, password: randomUUID() };
    await call("/account/reset-password", 400, null, payload);
    const factor = id === ownerId ? ownerLogin.codes[0] : adminLogin.codes[0];
    await call("/account/reset-password", id === ownerId ? 400 : 204, null, {
      ...payload,
      factor,
    });
    if (id === adminId) {
      const retry = await call("/login", 202, null, {
        email,
        password: payload.password,
      });
      await call("/login", 401, null, { challenge: retry.challenge, factor });
      await call("/login", 200, null, {
        challenge: retry.challenge,
        factor: adminLogin.codes[1],
      });
    }
  }
  const worker = await register("hca");
  const nurse = await register("nurse");
  assert.equal((await call("/super-admin", 200, owner)).pendingStaff, 2);
  await call("/login", 401, null, worker);
  await call("/ward", 401);
  const {
    rows: [boss],
  } = await pool.query(
    "INSERT INTO users(first_name,last_name,email,role,password_hash,is_active) VALUES('Test','Admin',$1,'admin','disabled',true) RETURNING id",
    [suffix],
  );
  const admin = "a".repeat(32) + suffix.replaceAll("-", "");
  await pool.query(
    "INSERT INTO sessions VALUES(encode(sha256($1::bytea),'hex'),$2,now()+interval '1 hour')",
    [admin, boss.id],
  );
  const ward = await call("/admin/wards", 201, admin, { name: suffix });
  await call(
    "/admin/staff/" + ownerId,
    404,
    admin,
    { role: "nurse", active: true, wardId: ward.id },
    "PATCH",
  );
  const other = await call("/admin/wards", 201, admin, {
    name: "other" + suffix,
  });
  const directory = await call("/admin/directory", 200, admin);
  for (const user of directory.staff.filter((s) => s.email.includes(suffix))) {
    await call(
      "/admin/staff/" + user.id,
      204,
      admin,
      { role: user.role, active: true, wardId: ward.id },
      "PATCH",
    );
  }
  assert.equal((await call("/super-admin", 200, owner)).pendingStaff, 0);
  const h = (await call("/login", 200, null, worker)).token;
  const n = (await call("/login", 200, null, nurse)).token;
  await call("/admin/directory", 403, h);
  await call("/admin/directory", 403, n);
  await call("/ward", 403, admin);
  await call("/me/preferences", 204, h, { options: { dark: true } }, "PATCH");
  await call("/me/preferences", 204, h, { seen: true }, "PATCH");
  await call(
    "/me/preferences",
    400,
    h,
    { options: { role: "admin" } },
    "PATCH",
  );
  const profile = await call("/me", 200, h);
  assert.equal(profile.preferences.dark, true);
  assert.ok(profile.feed_seen_at);
  assert.deepEqual((await call("/me", 200, n)).preferences, {});
  const person = { first: "Test", last: "Patient", bed: "A1", wardId: ward.id };
  const patient = await call("/admin/patients", 201, admin, person);
  await call("/admin/patients", 409, admin, person);
  const foreign = await call("/admin/patients", 201, admin, {
    ...person,
    wardId: other.id,
  });
  await call("/ward/patients/" + foreign.patient_code + "/cases", 404, h, {
    reason: "Test",
  });
  const shifts = "/ward/shifts";
  const board = async (token = n) => (await call("/ward", 200, token)).board;
  const write = async (op, body = {}, token = n, status = 204) => {
    const { shift } = await board(token);
    await call(shifts, status, token, {
      op,
      shift: shift?.id,
      revision: shift?.revision,
      ...body,
    });
  };
  await write("start", { label: "Early" }, h, 403);
  await write("start", { label: "Early" });
  await write("start", { label: "Duplicate" }, n, 409);
  const initial = await board();
  await write(
    "assign",
    { patient: foreign.patient_code, hca: profile.id },
    n,
    404,
  );
  await write(
    "assign",
    { patient: patient.patient_code, hca: ownerId },
    n,
    400,
  );
  await write("assign", { patient: patient.patient_code, hca: profile.id });
  await write("end", { revision: initial.shift.revision }, n, 409);
  const draft = {
    title: "Follow up",
    priority: "Routine",
    due: Date.now() + 3600000,
    patient: patient.patient_code,
  };
  await write("create", draft, h, 403);
  await write("create", draft);
  const task = (await board(h)).tasks[0].id;
  const secondHca = await pool.query(
    "INSERT INTO users(first_name,last_name,email,role,password_hash,is_active,ward_id) VALUES('Other','HCA',$1,'hca','disabled',true,$2) RETURNING id",
    [randomUUID() + "@example.test", ward.id],
  );
  const secondId = secondHca.rows[0].id;
  const secondToken = randomUUID().replaceAll("-", "").repeat(2);
  await pool.query(
    "INSERT INTO sessions VALUES(encode(sha256($1::bytea),'hex'),$2,now()+interval '1 hour')",
    [secondToken, secondId],
  );
  assert.equal((await board(secondToken)).tasks.length, 0);
  await write("complete", { task }, secondToken, 403);
  await write("assign", { patient: patient.patient_code, hca: secondId });
  assert.equal((await board(secondToken)).tasks[0].id, task);
  assert.equal((await board(h)).tasks.length, 0);
  await write("assign", { patient: patient.patient_code, hca: profile.id });
  await write("end", {}, n, 409);
  await write("priority", { task });
  await write("handover", { label: "Night" });
  assert.equal((await board(h)).tasks[0].priority, "High");
  await write("complete", { task }, n, 403);
  await write("complete", { task }, h);
  await write("complete", { task }, h, 409);
  await write("review", { task }, h, 403);
  await write("review", { task });
  assert.equal((await board(h)).tasks[0].status, "Reviewed");
  await write("end");
  assert.equal((await board()).shift, null);
  await write("start", { label: "Transfer" });
  await write("assign", { patient: patient.patient_code, hca: profile.id });
  await write("create", draft);
  await pool.query(
    "UPDATE patients SET status='discharged' WHERE patient_code=$1",
    [patient.patient_code],
  );
  assert.equal((await board()).outside, 1);
  await write("end", {}, n, 409);
  await write("handover", { label: "After transfer", outside: 1 });
  assert.equal((await board()).tasks.length, 0);
  await write("end");
  await pool.query(
    "UPDATE patients SET status='active' WHERE patient_code=$1",
    [patient.patient_code],
  );
  const path = "/ward/patients/" + patient.patient_code;
  const reading = {
    at: Date.now() - 600000,
    values: [12, 96, 120, 70, 37],
    oxygen: "No",
    consciousness: "Alert",
    eligible: true,
    scale: 1,
    flag: false,
  };
  const record = (minute, values, extra = {}) =>
    call(path + "/observations", 201, h, {
      ...reading,
      at: reading.at + 60000 * minute,
      values,
      ...extra,
    });
  const snapshot = () => call("/ward", 200, n);
  const first = await record(0, reading.values, { news2_score: 20 });
  assert.equal(first.news2_score, 0);
  assert.equal((await snapshot()).cases.length, 0);
  await call(path + "/observations", 409, h, reading);
  await call(path + "/observations", 400, h, { ...reading, scale: 2 });
  await record(1, [12, 96, 120, 100, 37]);
  const data = await snapshot();
  assert.equal(data.cases[0].priority, "low");
  const event = "/ward/cases/" + data.cases[0].escalation_id + "/events";
  const currentCase = async () => (await snapshot()).cases[0];
  const advance = async (stage) =>
    call(event, 204, n, {
      stage,
      note: "review",
      eventId: (await currentCase()).events.at(-1).id,
    });
  await call(event, 403, h, { stage: "acknowledged", note: "test" });
  await call(event, 409, n, { stage: "closed", note: "test" });
  await advance("acknowledged");
  const priorEvent = (await currentCase()).events.at(-1).id;
  await record(2, [12, 96, 90, 70, 37]);
  assert.equal((await currentCase()).priority, "medium");
  assert.equal((await currentCase()).status, "pending");
  const oldPending = (await currentCase()).events.at(-1).id;
  await record(3, [22, 95, 98, 70, 37]);
  await call(event, 409, n, {
    stage: "acknowledged",
    eventId: oldPending,
    note: "stale",
  });
  await call(path + "/handovers", 409, h, {
    drafted: true,
    source: first.obs_id,
    eventId: priorEvent,
    note: "stale",
    recipientId: (await call("/me", 200, n)).id,
  });
  assert.equal((await currentCase()).priority, "high");
  await record(4, [22, 95, 98, 115, 37]);
  assert.equal((await currentCase()).priority, "critical");
  await advance("acknowledged");
  await record(5, [22, 95, 98, 115, 37]);
  assert.equal((await currentCase()).status, "pending");
  await advance("acknowledged");
  await record(6, reading.values);
  assert.equal((await currentCase()).priority, "critical");
  assert.equal((await currentCase()).status, "acknowledged");
  await call(path + "/cases", 201, h, { reason: "New concern" });
  assert.equal((await snapshot()).cases.length, 1);
  await advance("acknowledged");
  await advance("in_review");
  await advance("closed");
  assert.equal((await currentCase()).status, "closed");
  await record(7, reading.values, { flag: true });
  assert.equal((await snapshot()).cases.length, 2);
  const recipientId = (await call("/me", 200, n)).id;
  const save = { operation: "save", note: "Private draft" };
  const { revision } = await call(path + "/handovers", 200, h, save);
  assert.equal((await snapshot()).drafts.length, 0);
  assert.equal((await snapshot()).notes.length, 0);
  assert.equal((await call("/ward", 200, h)).drafts[0].revision, revision);
  await call(path + "/handovers", 409, n, { operation: "discard", revision });
  await call(path + "/handovers", 409, h, save);
  await call(path + "/handovers", 400, h, {
    recipientId: profile.id,
    revision,
    note: "Test",
  });
  assert.equal((await call("/ward", 200, h)).drafts.length, 1);
  const note = await call(path + "/handovers", 201, h, {
    revision,
    recipientId,
    note: "Test",
  });
  assert.equal((await call("/ward", 200, h)).drafts.length, 0);
  assert.equal((await snapshot()).notes[0].handover_id, note.handover_id);
  assert.equal((await call("/ward", 200, secondToken)).notes.length, 0);
  const review = "/ward/handovers/" + note.handover_id + "/review";
  await call(review, 404, h, {});
  await call(review, 204, n, {});
  const recovery = "/account/security";
  const target = recipientId;
  const help = { action: "assist", target, verified: true, current: password };
  await call(recovery, 403, h, help);
  await call(recovery, 403, owner, { ...help, current: "incorrect" });
  await call(recovery, 400, owner, { ...help, verified: false });
  const firstCode = (await call(recovery, 200, owner, help)).code;
  await pool.query(
    "UPDATE password_reset_tokens SET expires_at=now() WHERE user_id=$1",
    [target],
  );
  const next = randomUUID();
  const reset = "/account/reset-password";
  await call(reset, 400, null, { code: firstCode, password: next });
  const second = (await call(recovery, 200, owner, help)).code;
  await call(
    "/admin/staff/" + target,
    204,
    admin,
    { wardId: ward.id, role: "nurse", active: false },
    "PATCH",
  );
  await call(reset, 400, null, { code: second, password: next });
  await call(
    "/admin/staff/" + target,
    204,
    admin,
    { wardId: ward.id, role: "nurse", active: true },
    "PATCH",
  );
  await call(reset, 400, null, { code: second, password: next });
  const previous = (await call("/login", 200, null, nurse)).token;
  const recoveryCode = (await call(recovery, 200, owner, help)).code;
  await call(reset, 204, null, { code: recoveryCode, password: next });
  await call(reset, 400, null, { code: recoveryCode, password: next });
  await call("/me", 401, previous);
  await call("/login", 401, null, nurse);
  const changed = (
    await call("/login", 200, null, { ...nurse, password: next })
  ).token;
  await call(recovery, 403, changed, {
    action: "change",
    current: "wrong",
    password,
  });
  await call(recovery, 204, changed, {
    action: "change",
    current: next,
    password,
  });
  await call("/me", 401, changed);
  await call("/logout", 204, h, {});
  await call("/me", 401, h);
  const newOwnerPassword = randomUUID();
  await assert.rejects(
    recoverOwner(email, newOwnerPassword, adminLogin.codes[2]),
  );
  await assert.rejects(recoverOwner(ownerEmail, newOwnerPassword, "invalid"));
  await recoverOwner(ownerEmail, newOwnerPassword, ownerLogin.codes[0]);
  await call("/me", 401, owner);
  await call("/login", 401, null, { email: ownerEmail, password });
  const retry = await call("/login", 202, null, {
    email: ownerEmail,
    password: newOwnerPassword,
  });
  await call("/login", 401, null, {
    challenge: retry.challenge,
    factor: ownerLogin.codes[0],
  });
  await call("/login", 200, null, {
    challenge: retry.challenge,
    factor: ownerLogin.codes[1],
  });
});
