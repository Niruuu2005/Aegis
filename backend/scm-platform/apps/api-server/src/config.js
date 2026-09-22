const DEFAULTS = {
  APP_ENV: 'local',
  APP_NAME: 'aegis',
  APP_BASE_URL: 'http://localhost:8080',
  APP_TIMEZONE: 'UTC',
  LOG_LEVEL: 'debug',
  PORT: '8080',
  DATABASE_URL: 'postgres://scm:scm@localhost:5432/scm',
  QUEUE_URL: 'redis://localhost:6379/0',
  JWT_ISSUER: 'scm-local',
  JWT_SECRET: 'change-me-in-dev-only',
  JWT_SECRET_CURRENT: '',
  JWT_SECRET_PREVIOUS: '',
  JWT_ACCESS_TOKEN_TTL_SECONDS: '3600',
  FEATURE_LOCAL_AUTH: 'true',
  FEATURE_SSO: 'false',
  FEATURE_MFA_REQUIRED_FOR_PRIVILEGED: 'false',
  FEATURE_AUTH_REQUIRED: 'true',
  VAULT_ALLOWED_DB_ROLES: ''
};

function readBool(value) {
  return String(value).toLowerCase() === 'true';
}

function readNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function loadConfig(env = process.env) {
  const merged = { ...DEFAULTS, ...env };

  return {
    appEnv: merged.APP_ENV,
    appName: merged.APP_NAME,
    appBaseUrl: merged.APP_BASE_URL,
    appTimezone: merged.APP_TIMEZONE,
    logLevel: merged.LOG_LEVEL,
    port: readNumber(merged.PORT, 8080),
    databaseUrl: merged.DATABASE_URL,
    queueUrl: merged.QUEUE_URL,
    jwtIssuer: merged.JWT_ISSUER,
    jwtSecret: merged.JWT_SECRET_CURRENT || merged.JWT_SECRET,
    jwtSecretCurrent: merged.JWT_SECRET_CURRENT || merged.JWT_SECRET,
    jwtSecretPrevious: merged.JWT_SECRET_PREVIOUS || null,
    jwtAccessTokenTtlSeconds: readNumber(merged.JWT_ACCESS_TOKEN_TTL_SECONDS, 3600),
    vaultAllowedDbRoles: new Set(
      String(merged.VAULT_ALLOWED_DB_ROLES || '')
        .split(',')
        .map((role) => role.trim())
        .filter(Boolean)
    ),
    features: {
      localAuth: readBool(merged.FEATURE_LOCAL_AUTH),
      sso: readBool(merged.FEATURE_SSO),
      mfaRequiredForPrivileged: readBool(merged.FEATURE_MFA_REQUIRED_FOR_PRIVILEGED),
      authRequired: readBool(merged.FEATURE_AUTH_REQUIRED)
    }
  };
}

module.exports = {
  DEFAULTS,
  loadConfig
};
