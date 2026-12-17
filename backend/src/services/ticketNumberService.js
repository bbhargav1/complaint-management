import { Complaint } from '../models/Complaint.js';

export async function generateTicketNumber() {
  const year = new Date().getFullYear();
  const prefix = `CMP-${year}-`;
  const latest = await Complaint.findOne({ ticketNumber: { $regex: `^${prefix}` } })
    .sort({ ticketNumber: -1 })
    .select('ticketNumber')
    .lean();

  let nextSeq = 1;
  if (latest?.ticketNumber) {
    const parts = latest.ticketNumber.split('-');
    const lastNum = Number.parseInt(parts[2], 10);
    if (!Number.isNaN(lastNum)) {
      nextSeq = lastNum + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}
