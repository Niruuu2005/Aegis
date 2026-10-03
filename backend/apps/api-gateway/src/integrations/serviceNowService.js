/**
 * Domain 8.7: ServiceNow ITSM Change Request (CR) Integration
 * Validates remediation and root elevation against active ServiceNow Change Requests (CHG-xxxxxx)
 */

import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:servicenow');

export class ServiceNowService {
  constructor() {
    this.changeRequests = new Map();
    this.seedDemoChangeRequests();
  }

  seedDemoChangeRequests() {
    const now = Date.now();
    this.changeRequests.set('CHG-0001001', {
      number: 'CHG-0001001',
      title: 'CIS Linux Kernel Benchmark Hardening',
      state: 'APPROVED',
      phase: 'SCHEDULED',
      risk: 'Moderate',
      ci_item: 'aegis-lab-linux',
      asset_id: 'd651ef50-a300-4ee5-8717-8ba06737355e',
      start_date: new Date(now - 3600 * 1000).toISOString(),
      end_date: new Date(now + 7200 * 1000).toISOString(),
      assigned_to: 'SecOps-Alice',
      cab_approved: true
    });

    this.changeRequests.set('CHG-0001002', {
      number: 'CHG-0001002',
      title: 'Expired Maintenance Window',
      state: 'APPROVED',
      phase: 'SCHEDULED',
      risk: 'High',
      ci_item: 'prod-dc-01',
      start_date: new Date(now - 86400 * 1000).toISOString(),
      end_date: new Date(now - 3600 * 1000).toISOString(),
      cab_approved: true
    });
  }

  /**
   * Validates if a change request is currently open, approved, and valid for the asset
   */
  async validateChangeRequest({ crNumber, assetId, executionTime = new Date() }) {
    if (!crNumber || !/^CHG-\d{5,10}$/i.test(crNumber.trim())) {
      throw new ProblemDetailsException({
        status: 400,
        title: 'Invalid Change Request Number',
        detail: `ServiceNow Change Request must follow format 'CHG-xxxxxxx'. Received: '${crNumber}'.`,
        type: 'https://aegis.defense.gov/errors/invalid-cr-format'
      });
    }

    const cr = this.changeRequests.get(crNumber.toUpperCase());
    if (!cr) {
      throw new ProblemDetailsException({
        status: 404,
        title: 'ServiceNow CR Not Found',
        detail: `Change Request '${crNumber}' does not exist in enterprise ServiceNow instance.`,
        type: 'https://aegis.defense.gov/errors/cr-not-found'
      });
    }

    // 1. Validate Approval State
    const validStates = ['APPROVED', 'SCHEDULED', 'IMPLEMENT'];
    if (!validStates.includes(cr.state.toUpperCase())) {
      throw new ProblemDetailsException({
        status: 422,
        title: 'ServiceNow CR Not Approved',
        detail: `Change Request '${crNumber}' is in state '${cr.state}'. Must be APPROVED or SCHEDULED.`,
        type: 'https://aegis.defense.gov/errors/cr-not-approved'
      });
    }

    // 2. Validate Active Change Window
    const execMs = new Date(executionTime).getTime();
    const startMs = new Date(cr.start_date).getTime();
    const endMs = new Date(cr.end_date).getTime();

    if (execMs < startMs || execMs > endMs) {
      throw new ProblemDetailsException({
        status: 423,
        title: 'Outside ServiceNow Change Window',
        detail: `Change Request '${crNumber}' window is from ${cr.start_date} to ${cr.end_date}. Current execution is outside window.`,
        type: 'https://aegis.defense.gov/errors/cr-window-closed'
      });
    }

    // 3. Asset Scoping Validation
    if (assetId && cr.asset_id && cr.asset_id !== assetId) {
      throw new ProblemDetailsException({
        status: 422,
        title: 'ServiceNow CR Target Asset Mismatch',
        detail: `CR '${crNumber}' is bound to asset '${cr.asset_id}', cannot be used for target '${assetId}'.`,
        type: 'https://aegis.defense.gov/errors/cr-asset-mismatch'
      });
    }

    logger.info('ServiceNow Change Request successfully validated', {
      crNumber,
      state: cr.state,
      start: cr.start_date,
      end: cr.end_date
    });

    return {
      valid: true,
      crNumber: cr.number,
      title: cr.title,
      state: cr.state,
      risk: cr.risk,
      assignedTo: cr.assigned_to,
      cabApproved: cr.cab_approved,
      window: { start: cr.start_date, end: cr.end_date }
    };
  }

  /**
   * Creates or updates a ServiceNow Change Request
   */
  async registerChangeRequest(crData) {
    const num = crData.number || `CHG-000${Math.floor(1000 + Math.random() * 9000)}`;
    const cr = {
      number: num,
      title: crData.title,
      state: crData.state || 'APPROVED',
      phase: crData.phase || 'SCHEDULED',
      risk: crData.risk || 'Moderate',
      asset_id: crData.assetId,
      start_date: crData.startDate || new Date().toISOString(),
      end_date: crData.endDate || new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
      assigned_to: crData.assignedTo || 'SecOps-Engineer',
      cab_approved: true
    };
    this.changeRequests.set(num, cr);
    return cr;
  }
}

export const serviceNowService = new ServiceNowService();
