const { createApp } = require('./app');
const { loadConfig } = require('./config');
const { createLogger } = require('./logger');
const { pool } = require('./db');
const { processNotificationQueue } = require('./notify');

const config = loadConfig();
const logger = createLogger({ service: 'api-server' });

const DEFAULT_JWT = 'change-me-in-dev-only';
const DEFAULT_CRED_HINT = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
if (config.appEnv === 'prod') {
  if (!config.jwtSecret || config.jwtSecret === DEFAULT_JWT) {
    throw new Error('Refusing to start: JWT_SECRET must be set to a non-default value when APP_ENV=prod');
  }
  const cred = process.env.CREDENTIAL_KEY || '';
  if (!cred || cred === DEFAULT_CRED_HINT) {
    throw new Error('Refusing to start: CREDENTIAL_KEY must be set to a non-default value when APP_ENV=prod');
  }
  if (!config.features.authRequired) {
    throw new Error('Refusing to start: FEATURE_AUTH_REQUIRED must be true when APP_ENV=prod');
  }
}

const server = createApp({ config, logger });

const NOTIFICATION_INTERVAL_MS = Number(process.env.NOTIFICATION_POLL_MS || 30000);
let notificationTimer = null;

server.listen(config.port, () => {
  logger.info('api server listening', {
    port: config.port,
    environment: config.appEnv,
    app: config.appName
  });

  notificationTimer = setInterval(() => {
    processNotificationQueue(pool)
      .then((result) => {
        if (result.processed > 0) {
          logger.info('notification queue drained', result);
        }
      })
      .catch((err) => {
        logger.error('notification queue processing failed', { error: err.message });
      });
  }, NOTIFICATION_INTERVAL_MS);

  if (typeof notificationTimer.unref === 'function') {
    notificationTimer.unref();
  }
});

function shutdown(signal) {
  logger.info('api server shutting down', { signal });
  if (notificationTimer) {
    clearInterval(notificationTimer);
  }
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
