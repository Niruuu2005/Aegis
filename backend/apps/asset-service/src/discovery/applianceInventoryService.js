import { TargetType, AssetType, AssetCriticality, AssetStatus, ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('asset-service:applianceInventory');

export const SUPPORTED_APPLIANCES = Object.freeze({
  CISCO_IOS: 'cisco_ios',
  ARISTA_EOS: 'arista_eos',
  PALO_ALTO_PANOS: 'palo_alto_panos',
  FORTINET_FORTIOS: 'fortinet_fortios'
});

export const APPLIANCE_ROLES = Object.freeze({
  CORE_SWITCH: 'CORE_SWITCH',
  DISTRIBUTION_SWITCH: 'DISTRIBUTION_SWITCH',
  EDGE_ROUTER: 'EDGE_ROUTER',
  NEXT_GEN_FIREWALL: 'NEXT_GEN_FIREWALL',
  VPN_CONCENTRATOR: 'VPN_CONCENTRATOR'
});

/**
 * Network & Security Appliance Inventory Service
 */
export class ApplianceInventoryService {
  /**
   * Validates and prepares network appliance registration payload.
   */
  static validateAppliancePayload({
    hostname,
    managementIp,
    applianceType,
    deviceRole,
    firmwareVersion,
    serialNumber,
    networkZone = 'dmz',
    credentialRef,
    criticality = AssetCriticality.TIER_0
  }, correlationId) {
    if (!hostname || typeof hostname !== 'string') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Validation Error',
        status: 400,
        detail: 'Appliance hostname is required.',
        correlationId
      });
    }

    if (!managementIp || typeof managementIp !== 'string') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Validation Error',
        status: 400,
        detail: 'Management IP address is required for network appliances.',
        correlationId
      });
    }

    const cleanApplianceType = (applianceType || '').toLowerCase();
    if (!Object.values(SUPPORTED_APPLIANCES).includes(cleanApplianceType)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Validation Error',
        status: 400,
        detail: `applianceType must be one of: ${Object.values(SUPPORTED_APPLIANCES).join(', ')}.`,
        correlationId
      });
    }

    const cleanRole = (deviceRole || APPLIANCE_ROLES.NEXT_GEN_FIREWALL).toUpperCase();
    if (!Object.values(APPLIANCE_ROLES).includes(cleanRole)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Validation Error',
        status: 400,
        detail: `deviceRole must be one of: ${Object.values(APPLIANCE_ROLES).join(', ')}.`,
        correlationId
      });
    }

    const cleanCredRef = credentialRef || `vault://network/appliances/${cleanApplianceType}/${hostname.trim().toLowerCase()}`;

    return {
      hostname: hostname.trim().toLowerCase(),
      ipAddress: managementIp.trim(),
      osType: TargetType.NETWORK,
      assetType: AssetType.NETWORK_APPLIANCE,
      environment: 'prod',
      criticality,
      networkZone,
      credentialRef: cleanCredRef,
      status: AssetStatus.ACTIVE,
      tags: [`network:${cleanApplianceType}`, `role:${cleanRole.toLowerCase()}`],
      platformMetadata: {
        applianceType: cleanApplianceType,
        deviceRole: cleanRole,
        firmwareVersion: firmwareVersion || 'UNKNOWN',
        serialNumber: serialNumber || 'SN-UNKNOWN'
      }
    };
  }
}
