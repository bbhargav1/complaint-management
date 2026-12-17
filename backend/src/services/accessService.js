import { AppError } from '../utils/AppError.js';

export function canViewComplaint(user, complaint) {
  if (!user || !complaint) return false;
  if (user.role === 'supervisor') return true;

  const userId = String(user._id);
  const customerId = String(complaint.customerId?._id || complaint.customerId);

  if (user.role === 'customer') {
    return customerId === userId;
  }

  if (user.role === 'agent') {
    const assignedTo = complaint.assignedTo ? String(complaint.assignedTo?._id || complaint.assignedTo) : null;
    if (assignedTo === userId) return true;
    // Private complaints are isolated from unassigned agents
    return !complaint.isPrivate;
  }

  return false;
}

export function assertCanViewComplaint(user, complaint) {
  if (!canViewComplaint(user, complaint)) {
    throw new AppError('You do not have permission to access this complaint.', 403, 'FORBIDDEN');
  }
}

export function buildRoleListFilter(user) {
  if (user.role === 'supervisor') {
    return {};
  }
  if (user.role === 'customer') {
    return { customerId: user._id };
  }
  if (user.role === 'agent') {
    return {
      $or: [{ assignedTo: user._id }, { isPrivate: false }]
    };
  }
  return { _id: null };
}
