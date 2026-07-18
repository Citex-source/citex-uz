module.exports = {
  apps: [
    {
      name: 'inlibrary-server',
      script: './server/cluster.js',
      cwd: __dirname,
      interpreter: 'node',
      interpreter_args: '--env-file=./server/.env',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '2G',
      kill_timeout: 5000,
      listen_timeout: 10000,
      env: {
        NODE_ENV: 'production',
        CLUSTER_WORKERS: '8',
      },
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      error_file: './logs/server-error.log',
      out_file: './logs/server-out.log',
      merge_logs: true,
    },
    // optional background workers — disabled by default
  ],
}
