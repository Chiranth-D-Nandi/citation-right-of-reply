#!/usr/bin/env node
const origin = process.argv[2];
if (!origin || origin === "--help" || origin === "-h") {
  console.log("Usage: reply-endpoint-check <origin-url>");
  process.exit(origin ? 0 : 1);
}

const base = origin.replace(/\/+$/, "");
for (const path of ["/.well-known/stet-reply.json", "/reply-endpoint.json"]) {
  try {
    const res = await fetch(base + path, { method: "GET" });
    if (res.ok) {
      const json = await res.json();
      if (json?.schema === "stet.reply-endpoint/1" && json?.deliver) {
        console.log(`ACCEPTS_REPLY ${base}${path} deliver=${json.deliver}`);
        process.exit(0);
      }
    }
  } catch { /* try next */ }
}
console.log(`NO_DESCRIPTOR ${base}`);
process.exit(1);
