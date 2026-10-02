/**
 * Domain 8.6: Fine-Grained RBAC & ABAC Claims Middleware
 * Evaluates Role-Based and Attribute-Based Access Control policies
 */

import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:rbac-abac');

export const RoleHierarchy = {
  'SecOps-Admin': 4,
  'Compliance-Auditor': 3,
  'Fleet-Operator': 2,
  'Read-Only-Viewer': 1
};

export function enforceRbacAbac({
  requiredRole,
  requiredAction,
  targetZone,
  targetCriticality,
  requireMfa = false
} = {}) {
  return (req, res, next) => {
    const user = req.user;
    if (!user) {
      return next(new ProblemDetailsException({
        status: 401,
        title: 'Unauthorized',
        detail: 'Authentication is required to access this resource.',
        type: 'https://aegis.defense.gov/errors/unauthorized'
      }));
    }

    // 1. RBAC Evaluation
    if (requiredRole) {
      const userRoles = user.roles || [];
      const hasDirectRole = userRoles.includes(requiredRole) || userRoles.includes('admin') || userRoles.includes('SecOps-Admin');
      const userMaxWeight = Math.max(...userRoles.map(r => RoleHierarchy[r] || 0), 0);
      const reqWeight = RoleHierarchy[requiredRole] || 1;

      if (!hasDirectRole && userMaxWeight < reqWeight) {
        logger.warn('RBAC Access Denied', { user: user.username, userRoles, requiredRole });
        return next(new ProblemDetailsException({
          status: 403,
          title: 'RBAC Access Denied',
          detail: `User '${user.username}' requires role '${requiredRole}'. Granted roles: [${userRoles.join(', ')}].`,
          type: 'https://aegis.defense.gov/errors/forbidden-role'
        }));
      }
    }

    // 2. ABAC Evaluation: Network Zone Perimeter
    if (targetZone) {
      const allowedZones = user.attributes?.allowedNetworkZones || ['*'];
      if (!allowedZones.includes('*') && !allowedZones.includes(targetZone)) {
        logger.warn('ABAC Network Zone Access Denied', { user: user.username, targetZone, allowedZones });
        return next(new ProblemDetailsException({
          status: 403,
          title: 'ABAC Network Zone Restriction',
          detail: `User '${user.username}' is not cleared for network zone '${targetZone}'. Cleared zones: [${allowedZones.join(', ')}].`,
          type: 'https://aegis.defense.gov/errors/forbidden-zone'
        }));
      }
    }

    // 3. ABAC Evaluation: Tier 0 Asset Criticality Gate
    if (targetCriticality === 'tier_0') {
      const isSecOpsAdmin = (user.roles || []).includes('SecOps-Admin');
      const isJitElevated = user.isJitElevated === true;
      if (!isSecOpsAdmin && !isJitElevated) {
        logger.warn('ABAC Tier 0 Criticality Gate Blocked', { user: user.username });
        return next(new ProblemDetailsException({
          status: 403,
          title: 'ABAC Tier 0 Clearance Required',
          detail: `Asset classified as Tier 0 (Mission-Critical). Requires SecOps-Admin role or active JIT Elevation checkout.`,
          type: 'https://aegis.defense.gov/errors/forbidden-criticality'
        }));
      }
    }

    // 4. ABAC Evaluation: Multi-Factor Authentication (MFA) Gate
    if (requireMfa && !user.mfaVerified && !(user.roles || []).includes('admin')) {
      logger.warn('ABAC MFA Required', { user: user.username });
      return next(new ProblemDetailsException({
        status: 403,
        title: 'MFA Step-Up Required',
        detail: `Operation '${requiredAction || 'Elevated Operation'}' requires verified MFA challenge before proceeding.`,
        type: 'https://aegis.defense.gov/errors/mfa-required'
      }));
    }

    next();
  };
}
