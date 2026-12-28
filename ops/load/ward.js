import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const base = "http://api:4000/api";
const users = Number(__ENV.LOAD_USERS);
const durations = {};
const failures = new Rate("workflow_errors");
const total = new Counter("workflow_requests");
const thresholds = {
  workflow_errors: ["rate<0.01"],
  checks: ["rate==1"],
  http_req_failed: ["rate<0.01"],
};
for (const name of ["ward", "send", "review"]) {
  durations[name] = new Trend(name + "_ms", true);
  thresholds[name + "_ms"] = ["p(95)<500", "p(99)<1000"];
}
export const options = {
  scenarios: { staff: {executor:"constant-vus", vus:users, duration:__ENV.LOAD_SECONDS+"s", gracefulStop:"12s"} },
  setupTimeout: "3m",
  summaryTrendStats: ["avg", "p(50)", "p(95)", "p(99)", "max", "count"],
  thresholds,
};
function request(path, token, body, name, status) {
  const response = http.request(body ? "POST" : "GET", base+path,
    body ? JSON.stringify(body) : null, {
      headers: {"Content-Type":"application/json", ...(token ? {Authorization:"Bearer "+token} : {})},
      timeout:"8s", redirects:0, tags:{name},
    });
  const ok = check(response, {[name+" status"]: r => r.status === status});
  if (durations[name]) {
    total.add(1);
    failures.add(!ok);
    durations[name].add(response.timings.duration);
  }
  if (!ok && !durations[name]) throw Error(name+" failed with HTTP "+response.status);
  return ok && status !== 204 ? response.json() : null;
}
export function setup() {
  const staff = [];
  for (let i=1; i<=users; i++) {
    const {token} = request("/login", null, {email:"staff"+i+"@load.test",password:__ENV.LOAD_PASSWORD}, "login", 200);
    const {id,role} = request("/me", token, null, "profile", 200);
    if (role !== (i%2 ? "hca" : "nurse")) throw Error("Unexpected role");
    staff.push({token,id,role});
  }
  return staff;
}
export default function (staff) {
  const user = staff[__VU-1];
  const data = request("/ward", user.token, null, "ward", 200);
  if (data && check(data, {
    "correct ward patients": d => d.patients.length === 2 && d.patients.every(p => ["DEMO-001","DEMO-002"].includes(p.patient_code)),
    "private handovers": d => d.notes.every(n => n.created_by === user.id || n.recipient_id === user.id),
  })) {
    if (user.role === "hca" && __ITER % 4 === 0) {
      const patient = __VU % 4 === 1 ? "DEMO-001" : "DEMO-002";
      request("/ward/patients/"+patient+"/handovers", user.token,
        {note:"Synthetic load run "+__ITER, recipientId:staff[__VU].id}, "send", 201);
    } else if (user.role === "nurse") {
      const note = data.notes.find(n => !n.reviewed_at && n.recipient_id === user.id);
      if (note) request("/ward/handovers/"+note.handover_id+"/review", user.token, {}, "review", 204);
    }
  }
  sleep(0.5+Math.random());
}
export function handleSummary(data) {
  return {stdout: JSON.stringify({metrics:data.metrics,checks:data.root_group.checks})};
}
