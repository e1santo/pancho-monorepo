module.exports = {
  apps: [
    {
      name: 'pancho-trainer',
      cwd: '/home/matias/pancho-bot/pancho-trainer',
      script: 'src/server.js',
      node_args: '',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      autorestart: true,
      env: {
        NODE_ENV: 'production'
        // Las .env se cargan dentro del código con dotenv; no hace falta repetir acá.
      },
      error_file: '/home/matias/.pm2/logs/pancho-trainer-error.log',
      out_file:   '/home/matias/.pm2/logs/pancho-trainer-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss'
    },

    {
      name: 'pancho-api',
      cwd: '/home/matias/pancho-bot/pancho-api',
      script: 'src/server.js',
      node_args: '',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      autorestart: true,
      env: {
        NODE_ENV: 'production'
      },
      error_file: '/home/matias/.pm2/logs/pancho-api-error.log',
      out_file:   '/home/matias/.pm2/logs/pancho-api-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss'
    },

    {
      name: 'pancho-chatbot',
      cwd: '/home/matias/pancho-bot/pancho-chatbot',
      script: 'index.js',
      node_args: '',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      autorestart: true,
      env: {
        NODE_ENV: 'production'
      },
      error_file: '/home/matias/.pm2/logs/pancho-chatbot-error.log',
      out_file:   '/home/matias/.pm2/logs/pancho-chatbot-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss'
    }
  ]
}

