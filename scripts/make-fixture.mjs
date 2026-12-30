import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { signPayload, keyDocument } from "../packages/stet-check/src/attest.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(ROOT, "examples", "selfsigned");
fs.mkdirSync(outDir, { recursive: true });

const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const pubJwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
const privJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);

const kid = `stet-selfsigned-${new Date().toISOString().slice(0, 10)}`;
const keyDoc = keyDocument({ kid, jwk: pubJwk, created: new Date().toISOString(), status: "active" });

const reply = await signPayload(
  {
    schema: "stet.reply/1",
    recordId: "sumner-bmj-2014",
    passageId: "p1",
    stance: "clarify",
    stanceAsSent: "clarify",
    body: "Self-signed reproducible fixture referencing passage p1.",
    parent: null,
    createdAt: new Date().toISOString()
  },
  privJwk,
  { domain: "stet.reply/1", kid }
);

const tampered = {
  ...reply,
  body: reply.body.replace("p1", "p2")
};

fs.writeFileSync(path.join(outDir, "stet-key.json"), JSON.stringify(keyDoc, null, 2) + "\n", "utf8");
fs.writeFileSync(path.join(outDir, "reply.json"), JSON.stringify(reply, null, 2) + "\n", "utf8");
fs.writeFileSync(path.join(outDir, "reply.tampered.json"), JSON.stringify(tampered, null, 2) + "\n", "utf8");

console.log(`Generated examples/selfsigned/{reply.json,reply.tampered.json,stet-key.json} kid=${kid}`);
