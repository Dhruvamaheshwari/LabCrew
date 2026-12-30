import { AuditLog } from '../models/index.js';

/**
 * Record an auditable action. Never throws (auditing must not break the request).
 * actor: user doc or null; req optional (for ip / user-agent).
 */
export async function audit(actor, action, { entityType, entityId, summary, meta, req } = {}) {
  try {
    await AuditLog.create({
      actor: actor?._id,
      actorName: actor?.name,
      actorRole: actor?.role,
      action,
      entityType,
      entityId: entityId ? String(entityId) : undefined,
      summary,
      meta,
      ip: req?.ip,
      userAgent: req?.headers?.['user-agent']?.slice(0, 200),
    });
  } catch (e) {
    console.error('Audit log failed:', e.message);
  }
}
