import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Category } from '../src/models/Category.js';
import { Complaint } from '../src/models/Complaint.js';
import { EscalationRule } from '../src/models/EscalationRule.js';

let mongoServer;
let app;

let customerAToken;
let customerBToken;
let agent1Token;
let agent2Token;
let supervisorToken;

let customerA;
let customerB;
let agent1;
let agent2;
let supervisor;
let defaultCategory;

async function loginAs(email, password = 'Password123!') {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  return res.body.token;
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  app = createApp();
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  await Promise.all(
    Object.values(mongoose.connection.collections).map((col) => col.deleteMany({}))
  );

  const hash = await bcrypt.hash('Password123!', 10);
  [customerA, customerB, agent1, agent2, supervisor] = await User.insertMany([
    { name: 'Customer A', email: 'a@example.test', passwordHash: hash, role: 'customer', isTestRecord: true },
    { name: 'Customer B', email: 'b@example.test', passwordHash: hash, role: 'customer', isTestRecord: true },
    { name: 'Agent 1', email: 'agent1@example.test', passwordHash: hash, role: 'agent', isTestRecord: true },
    { name: 'Agent 2', email: 'agent2@example.test', passwordHash: hash, role: 'agent', isTestRecord: true },
    { name: 'Supervisor', email: 'sup@example.test', passwordHash: hash, role: 'supervisor', isTestRecord: true }
  ]);

  defaultCategory = await Category.create({
    name: 'Billing & Refunds',
    slug: 'billing-refunds',
    description: 'Billing complaints',
    defaultPriority: 'high',
    slaResponseHours: 4,
    slaResolutionHours: 24,
    isTestRecord: true
  });

  [customerAToken, customerBToken, agent1Token, agent2Token, supervisorToken] = await Promise.all([
    loginAs('a@example.test'),
    loginAs('b@example.test'),
    loginAs('agent1@example.test'),
    loginAs('agent2@example.test'),
    loginAs('sup@example.test')
  ]);
});

describe('CM-PROJ-027 Acceptance & Core Journey Tests', () => {
  it('enforces authentication, prevents role escalation on register, and validates invalid input', async () => {
    const unauth = await request(app).get('/api/complaints');
    expect(unauth.status).toBe(401);

    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'New User',
      email: 'newuser@example.test',
      password: 'Password123!',
      role: 'supervisor'
    });
    expect(registerRes.status).toBe(201);
    expect(registerRes.body.user.role).toBe('customer');

    const badComplaint = await request(app)
      .post('/api/complaints')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({
        title: 'Bad',
        description: 'Short',
        categoryId: String(defaultCategory._id)
      });
    expect(badComplaint.status).toBe(400);
    expect(badComplaint.body.code).toBe('VALIDATION_ERROR');
  });

  it('isolates private complaints and internal notes across customers and unassigned agents', async () => {
    const tmpFile = path.join(process.cwd(), 'uploads', 'test-proof.txt');
    fs.mkdirSync(path.dirname(tmpFile), { recursive: true });
    fs.writeFileSync(tmpFile, 'Sensitive diagnostic log');

    const createRes = await request(app)
      .post('/api/complaints')
      .set('Authorization', `Bearer ${customerAToken}`)
      .field('title', 'Private account breach investigation')
      .field('description', 'Someone accessed my account from an unknown IP address.')
      .field('categoryId', String(defaultCategory._id))
      .field('priority', 'critical')
      .field('isPrivate', 'true')
      .attach('attachments', tmpFile);

    fs.unlinkSync(tmpFile);

    expect(createRes.status).toBe(201);
    const complaintId = createRes.body.complaint._id;
    const uploadedFilename = createRes.body.complaint.attachments[0].filename;

    // Customer B cannot list or view Customer A's private complaint or attachment
    const listB = await request(app)
      .get('/api/complaints')
      .set('Authorization', `Bearer ${customerBToken}`);
    expect(listB.status).toBe(200);
    expect(listB.body.complaints).toHaveLength(0);

    const viewB = await request(app)
      .get(`/api/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${customerBToken}`);
    expect(viewB.status).toBe(403);

    const fileB = await request(app)
      .get(`/api/complaints/${complaintId}/attachments/${uploadedFilename}`)
      .set('Authorization', `Bearer ${customerBToken}`);
    expect(fileB.status).toBe(403);

    // Unassigned Agent 2 cannot view private complaint
    const viewAgent2 = await request(app)
      .get(`/api/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${agent2Token}`);
    expect(viewAgent2.status).toBe(403);

    // Supervisor assigns private complaint to Agent 1
    const assignRes = await request(app)
      .post(`/api/complaints/${complaintId}/assign`)
      .set('Authorization', `Bearer ${supervisorToken}`)
      .send({ assignedTo: String(agent1._id), note: 'Handle confidentially' });
    expect(assignRes.status).toBe(200);

    // Agent 1 posts an internal note and a public update
    const internalRes = await request(app)
      .post(`/api/complaints/${complaintId}/messages`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ body: 'Internal security trace details', isInternalNote: true });
    expect(internalRes.status).toBe(201);

    const publicRes = await request(app)
      .post(`/api/complaints/${complaintId}/messages`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ body: 'We have secured your account and reset tokens.', isInternalNote: false });
    expect(publicRes.status).toBe(201);

    // Customer A cannot post internal notes
    const customerInternal = await request(app)
      .post(`/api/complaints/${complaintId}/messages`)
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({ body: 'Trying internal note', isInternalNote: true });
    expect(customerInternal.status).toBe(403);

    // Customer A sees public update only, never internal note
    const viewA = await request(app)
      .get(`/api/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(viewA.status).toBe(200);
    expect(viewA.body.messages).toHaveLength(1);
    expect(viewA.body.messages[0].body).toContain('secured your account');
  });

  it('triggers escalation on overdue SLA cases', async () => {
    await EscalationRule.create({
      name: 'Overdue Resolution Rule',
      triggerCondition: 'overdue_resolution',
      priorityFilter: 'all',
      thresholdValue: 0,
      actionBumpPriority: true,
      actionNotifySupervisor: true,
      isActive: true,
      isTestRecord: true
    });

    const pastDue = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const createdPast = new Date(Date.now() - 30 * 60 * 60 * 1000);

    const overdueComplaint = await Complaint.create({
      ticketNumber: 'CMP-2026-9001',
      title: 'Overdue billing reconciliation ticket',
      description: 'This ticket has exceeded its target resolution window.',
      customerId: customerA._id,
      categoryId: defaultCategory._id,
      priority: 'medium',
      status: 'in_progress',
      isPrivate: false,
      assignedTo: agent1._id,
      sla: {
        policyName: 'Billing & Refunds (MEDIUM)',
        firstResponseDueAt: createdPast,
        resolutionDueAt: pastDue,
        firstRespondedAt: createdPast
      },
      isTestRecord: true
    });

    const evalRes = await request(app)
      .post('/api/escalations/evaluate')
      .set('Authorization', `Bearer ${supervisorToken}`);

    expect(evalRes.status).toBe(200);
    expect(evalRes.body.escalatedComplaints).toHaveLength(1);
    expect(evalRes.body.escalatedComplaints[0]._id).toBe(String(overdueComplaint._id));

    const updated = await Complaint.findById(overdueComplaint._id).lean();
    expect(updated.isEscalated).toBe(true);
    expect(updated.escalationLevel).toBe(1);
    expect(updated.priority).toBe('high');
    expect(updated.sla.resolutionBreached).toBe(true);
  });

  it('requires a resolution note before resolving or closing, and supports full submit/triage/assign/resolve/reopen/confirm journey', async () => {
    // 1. Submit
    const submitRes = await request(app)
      .post('/api/complaints')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({
        title: 'Double billing on annual plan renewal',
        description: 'Charged twice for annual subscription renewal on March 10.',
        categoryId: String(defaultCategory._id),
        isPrivate: false
      });
    expect(submitRes.status).toBe(201);
    const id = submitRes.body.complaint._id;

    // 2. Triage
    const triageRes = await request(app)
      .patch(`/api/complaints/${id}/triage`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ priority: 'critical', note: 'Verified duplicate Stripe charge' });
    expect(triageRes.status).toBe(200);
    expect(triageRes.body.complaint.status).toBe('triaged');
    expect(triageRes.body.complaint.priority).toBe('critical');

    // 3. Assign (self-claim)
    const claimRes = await request(app)
      .post(`/api/complaints/${id}/assign`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ note: 'Agent 1 claiming from queue' });
    expect(claimRes.status).toBe(200);
    expect(claimRes.body.complaint.status).toBe('assigned');

    // 4. Attempt close/resolve without resolution note -> MUST fail
    const closeWithoutNote = await request(app)
      .patch(`/api/complaints/${id}/status`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'closed' });
    expect(closeWithoutNote.status).toBe(400);
    expect(closeWithoutNote.body.code).toBe('RESOLUTION_NOTE_REQUIRED');

    const resolveEmptyNote = await request(app)
      .post(`/api/complaints/${id}/resolve`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ resolutionNote: '' });
    expect(resolveEmptyNote.status).toBe(400);

    // 5. Resolve with valid note
    const resolveRes = await request(app)
      .post(`/api/complaints/${id}/resolve`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({
        resolutionNote: 'Refunded duplicate charge #ch_9912 back to original Visa card.',
        rootCause: 'Webhook retry caused duplicate capture.',
        correctiveAction: 'Added idempotency key check.'
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.complaint.status).toBe('resolved');

    // 6. Customer reopens
    const reopenRes = await request(app)
      .post(`/api/complaints/${id}/reopen`)
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({ reopenReason: 'Refund reference number is missing from my email receipt.' });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.complaint.status).toBe('reopened');
    expect(reopenRes.body.complaint.reopenCount).toBe(1);

    // 7. Agent re-resolves & Customer confirms closure
    const reresolveRes = await request(app)
      .post(`/api/complaints/${id}/resolve`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ resolutionNote: 'Sent PDF credit memo with refund reference #REF-7741.' });
    expect(reresolveRes.status).toBe(200);

    const confirmRes = await request(app)
      .post(`/api/complaints/${id}/confirm`)
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.complaint.status).toBe('closed');

    // 8. Resolution-time analytics reflects resolved complaint
    const analyticsRes = await request(app)
      .get('/api/analytics/resolution-time')
      .set('Authorization', `Bearer ${supervisorToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.summary.resolvedCount).toBe(1);
    expect(analyticsRes.body.summary.avgResolutionHours).toBeGreaterThan(0);
  });

  it('rejects unsupported file upload types cleanly', async () => {
    const badFile = path.join(process.cwd(), 'uploads', 'malicious.exe');
    fs.mkdirSync(path.dirname(badFile), { recursive: true });
    fs.writeFileSync(badFile, 'binary');

    const res = await request(app)
      .post('/api/complaints')
      .set('Authorization', `Bearer ${customerAToken}`)
      .field('title', 'Upload validation check')
      .field('description', 'Testing that executable files are rejected by server.')
      .field('categoryId', String(defaultCategory._id))
      .attach('attachments', badFile);

    fs.unlinkSync(badFile);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_FILE_TYPE');
  });
});
