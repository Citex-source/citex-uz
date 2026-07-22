// node:cluster бутстрап — primary форкает N воркеров, каждый импортит ESM-приложение.
// Воркеры ШАРЯТ один listening-сокет (порт из index.js), kernel балансит. pm2 = fork(1 процесс).
import cluster from "node:cluster"
const N = Number(process.env.CLUSTER_WORKERS || 4)
if (cluster.isPrimary) {
  console.log(`[cluster] primary ${process.pid} forking ${N} workers`)
  for (let i = 0; i < N; i++) cluster.fork()
  cluster.on("exit", (w, code, signal) => {
    console.error(`[cluster] worker ${w.process.pid} died (code=${code} sig=${signal}), reforking`)
    cluster.fork()
  })
} else {
  import("./index.js")
}
