import mongoose from 'mongoose';
import { User, ROLES } from '../models/index.js';
import { ApiError } from '../utils/http.js';

const oid = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'Invalid id');
  return new mongoose.Types.ObjectId(id);
};
export { oid };

/** Ids of staff the actor may see. null = unrestricted (super admin). */
export async function scopedStaffIds(actor, { adminId } = {}) {
  if (actor.role === ROLES.STAFF) return [actor._id];
  if (actor.role === ROLES.ADMIN) return User.find({ role: ROLES.STAFF, manager: actor._id }).distinct('_id');
  if (adminId) return User.find({ role: ROLES.STAFF, manager: oid(adminId) }).distinct('_id');
  return null;
}

/** Throws 403/404 unless the actor may access this staff member. Returns the staff doc. */
export async function assertStaffAccess(actor, staffId) {
  const staff = await User.findOne({ _id: oid(staffId), role: ROLES.STAFF });
  if (!staff) throw new ApiError(404, 'Staff member not found');
  if (actor.role === ROLES.SUPER) return staff;
  if (actor.role === ROLES.ADMIN && String(staff.manager) === String(actor._id)) return staff;
  if (actor.role === ROLES.STAFF && String(staff._id) === String(actor._id)) return staff;
  throw new ApiError(403, 'You do not have access to this staff member');
}

/**
 * Mongo filter on a `user` field respecting RBAC.
 * Optionally narrowed by ?staffId= (validated against scope) and ?adminId= (super admin only).
 */
export async function userFilter(actor, { staffId, adminId } = {}) {
  if (staffId) {
    await assertStaffAccess(actor, staffId);
    return { user: oid(staffId) };
  }
  const ids = await scopedStaffIds(actor, { adminId: actor.role === ROLES.SUPER ? adminId : undefined });
  return ids === null ? {} : { user: { $in: ids } };
}
