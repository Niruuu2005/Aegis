-- P1: MFA secret column + auth provider metadata
ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS mfa_secret_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT false;

-- Lab OIDC external subjects for seeded users
UPDATE app_users SET external_subject = 'lab-security-admin', auth_provider = 'oidc'
WHERE username = 'security.admin' AND (external_subject IS NULL OR external_subject = '');
