/**
 * Domain 8.14: SCIM 2.0 Directory Synchronization (RFC 7643 / RFC 7644)
 * Automated user and group provisioning from corporate identity directories (Okta / Azure AD)
 */

import crypto from 'node:crypto';
import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:scim');

export class ScimService {
  constructor() {
    this.users = new Map();
    this.groups = new Map();
    this.seedDefaultDirectory();
  }

  seedDefaultDirectory() {
    const adminId = '00000000-0000-0000-0000-000000000001';
    this.users.set(adminId, {
      id: adminId,
      userName: 'security.admin@defense.gov',
      name: { formatted: 'Security Admin', familyName: 'Admin', givenName: 'Security' },
      emails: [{ value: 'security.admin@defense.gov', primary: true }],
      active: true,
      roles: ['SecOps-Admin'],
      meta: {
        resourceType: 'User',
        created: new Date().toISOString(),
        lastModified: new Date().toISOString(),
        location: `/scim/v2/Users/${adminId}`
      }
    });

    const groupId = 'g-00000000-0000-0000-0000-000000000001';
    this.groups.set(groupId, {
      id: groupId,
      displayName: 'SecOps-Admin-Group',
      members: [{ value: adminId, display: 'Security Admin' }],
      meta: {
        resourceType: 'Group',
        created: new Date().toISOString(),
        lastModified: new Date().toISOString(),
        location: `/scim/v2/Groups/${groupId}`
      }
    });
  }

  /**
   * Lists SCIM Users with RFC 7644 ListResponse
   */
  listUsers({ startIndex = 1, count = 50, filter } = {}) {
    let all = Array.from(this.users.values());
    if (filter) {
      // Basic eq filter support e.g. userName eq "user@domain.com"
      const match = filter.match(/userName\s+eq\s+"([^"]+)"/i);
      if (match) {
        all = all.filter(u => u.userName.toLowerCase() === match[1].toLowerCase());
      }
    }

    const totalResults = all.length;
    const resources = all.slice(startIndex - 1, startIndex - 1 + count);

    return {
      schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
      totalResults,
      startIndex,
      itemsPerPage: resources.length,
      Resources: resources
    };
  }

  /**
   * Creates a new provisioned user via SCIM POST
   */
  createUser(userData) {
    if (!userData.userName) {
      throw new ProblemDetailsException({
        status: 400,
        title: 'SCM SCIM Validation Error',
        detail: 'userName is required for SCIM user creation.',
        type: 'urn:ietf:params:scim:api:messages:2.0:Error'
      });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const newUser = {
      id,
      userName: userData.userName,
      name: userData.name || { formatted: userData.userName },
      emails: userData.emails || [{ value: userData.userName, primary: true }],
      active: userData.active !== false,
      roles: userData.roles || ['Read-Only-Viewer'],
      meta: {
        resourceType: 'User',
        created: now,
        lastModified: now,
        location: `/scim/v2/Users/${id}`
      }
    };

    this.users.set(id, newUser);
    logger.info('Provisioned new SCIM user', { id, userName: newUser.userName });
    return newUser;
  }

  getUser(id) {
    return this.users.get(id) || null;
  }

  /**
   * Updates an existing user via SCIM PATCH / PUT
   */
  updateUser(id, patchData) {
    const user = this.users.get(id);
    if (!user) return null;

    if (patchData.active !== undefined) user.active = patchData.active;
    if (patchData.name) user.name = patchData.name;
    if (patchData.roles) user.roles = patchData.roles;
    user.meta.lastModified = new Date().toISOString();

    logger.info('Updated SCIM user attributes', { id, active: user.active });
    return user;
  }

  deleteUser(id) {
    return this.users.delete(id);
  }

  listGroups() {
    const all = Array.from(this.groups.values());
    return {
      schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
      totalResults: all.length,
      startIndex: 1,
      itemsPerPage: all.length,
      Resources: all
    };
  }
}

export const scimService = new ScimService();
