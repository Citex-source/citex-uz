// CommonJS-точка входа для pm2 cluster (pm2 require()-ит entry, а index.js — ESM).
// Динамический import() грузит ESM-приложение внутри cluster-воркера.
import("./index.js").catch((e) => { console.error("cluster-entry failed:", e); process.exit(1) })
