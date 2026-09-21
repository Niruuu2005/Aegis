const SENSITIVE_FIELD_PATTERN = /(password|secret|token|private_key|apikey|api_key|credential)/i;

function redactAuditValue(value) {
  if (Array.isArray(value)) {
    return value.map(redactAuditValue);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [
        key,
        SENSITIVE_FIELD_PATTERN.test(key) ? '[REDACTED]' : redactAuditValue(child)
      ])
    );
  }

  return value;
}

function auditEvent({ actor, action, objectType, objectId, beforeValue = null, afterValue = null, request }) {
  return {
    actor_user_id: actor ? actor.id : null,
    actor_username: actor ? actor.username : null,
    action,
    object_type: objectType,
    object_id: objectId || null,
    before_value: redactAuditValue(beforeValue),
    after_value: redactAuditValue(afterValue),
    ip_address: request ? request.ipAddress : null,
    user_agent: request ? request.userAgent : null,
    request_id: request ? request.requestId : null
  };
}

module.exports = {
  auditEvent,
  redactAuditValue
};
