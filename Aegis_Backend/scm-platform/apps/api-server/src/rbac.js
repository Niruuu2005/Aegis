function hasPermission(actor, permission) {
  if (!permission) {
    return true;
  }

  return Boolean(actor && Array.isArray(actor.permissions) && actor.permissions.includes(permission));
}

module.exports = {
  hasPermission
};
