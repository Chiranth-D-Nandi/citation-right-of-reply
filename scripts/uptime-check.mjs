const urls = process.argv.slice(2);
if (!urls.length) {
  console.error("Usage: node scripts/uptime-check.mjs <url1> [<url2> ...]");
  process.exit(1);
}

let allOk = true;
for (const u of urls) {
  try {
    const start = Date.now();
    const res = await fetch(u);
    const ms = Date.now() - start;
    console.log(`${res.status} ${ms}ms ${u}`);
    if (!res.ok) allOk = false;
  } catch (err) {
    console.log(`ERR 0ms ${u} (${err.message})`);
    allOk = false;
  }
}
process.exit(allOk ? 0 : 1);
