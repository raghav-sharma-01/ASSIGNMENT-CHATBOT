import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const base = process.env.APP_URL || 'http://127.0.0.1:3000';
const prefix = `smoke-${Date.now()}`;
const createdEmails = [`${prefix}@example.com`];
const createdJobTitles = [];
let tempJobId;
let tempDocumentId;
let tempPdfId;
const passed = [];

function makePdf(text) {
  const stream = `BT /F1 18 Tf 72 720 Td (${text.replace(/[()\\]/g, '\\$&')}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  let result = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(result));
    result += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(result);
  result += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(result);
}

async function request(path, { method = 'GET', session, body, form } = {}) {
  const headers = {};
  if (session) headers.Cookie = session;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: form || (body !== undefined ? JSON.stringify(body) : undefined)
  });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();
  return { status: response.status, data, response };
}

function check(name, condition) {
  assert.ok(condition, name);
  passed.push(name);
}

async function login(username, password = 'demo1234') {
  const result = await request('/api/login', { method: 'POST', body: { username, password } });
  check(`${username} login`, result.status === 200 && result.data.user.username === username);
  return result.response.headers.get('set-cookie')?.split(';', 1)[0];
}

async function expectStatus(name, call, status) {
  const result = await call;
  check(name, result.status === status);
  return result;
}

try {
  const home = await request('/');
  check('web page responds', home.status === 200 && home.data.includes('Hireflow'));
  await expectStatus('unauthenticated API is protected', request('/api/candidates'), 401);
  await expectStatus('bad password is rejected', request('/api/login', { method: 'POST', body: { username: 'manager', password: 'wrong' } }), 401);

  const manager = await login('manager');
  const recruiter = await login('recruiter');
  const viewer = await login('viewer');

  const overview = await request('/api/overview', { session: manager });
  check('overview returns pipeline totals', overview.status === 200 && overview.data.stages && overview.data.jobs);

  const job = await request('/api/jobs', { method: 'POST', session: manager, body: { title: `${prefix} role`, department: 'QA', location: 'Remote', openings: 1 } });
  check('create role', job.status === 201);
  tempJobId = job.data._id;
  check('viewer cannot delete role', (await request(`/api/jobs/${tempJobId}`, { method: 'DELETE', session: viewer })).status === 403);
  const editedJob = await request(`/api/jobs/${tempJobId}`, { method: 'PUT', session: manager, body: { title: `${prefix} role edited`, openings: 2, is_open: true } });
  check('edit role', editedJob.status === 200 && editedJob.data.openings === 2);

  const candidate = await request('/api/candidates', { method: 'POST', session: manager, body: { name: 'Smoke Candidate', email: createdEmails[0], job: tempJobId, stage: 'applied', skills: 'Node.js', notice_period_days: 14 } });
  check('create candidate', candidate.status === 201);
  const candidateId = candidate.data._id;
  check('duplicate candidate email is rejected', (await request('/api/candidates', { method: 'POST', session: manager, body: { name: 'Duplicate', email: createdEmails[0] } })).status === 400);
  check('candidate detail', (await request(`/api/candidates/${candidateId}`, { session: manager })).status === 200);
  check('candidate search/filter', (await request(`/api/candidates?q=${encodeURIComponent(prefix)}&stage=applied`, { session: manager })).data.some(c => c._id === candidateId));
  check('edit candidate', (await request(`/api/candidates/${candidateId}`, { method: 'PUT', session: manager, body: { notes: 'Smoke test note' } })).data.notes === 'Smoke test note');
  check('manager can move candidate', (await request(`/api/candidates/${candidateId}/stage`, { method: 'PATCH', session: manager, body: { stage: 'interview' } })).status === 200);
  check('recruiter can move to interview', (await request(`/api/candidates/${candidateId}/stage`, { method: 'PATCH', session: recruiter, body: { stage: 'screening' } })).status === 200);
  check('recruiter cannot move to offer', (await request(`/api/candidates/${candidateId}/stage`, { method: 'PATCH', session: recruiter, body: { stage: 'offer' } })).status === 403);
  check('viewer cannot write candidate', (await request('/api/candidates', { method: 'POST', session: viewer, body: { name: 'Blocked', email: `${prefix}-blocked@example.com` } })).status === 403);
  check('viewer can read candidates', (await request('/api/candidates', { session: viewer })).status === 200);
  check('viewer cannot delete candidate', (await request(`/api/candidates/${candidateId}`, { method: 'DELETE', session: viewer })).status === 403);
  const proposal = await request('/api/chat', { method: 'POST', session: manager, body: { message: 'Move Smoke Candidate to offer' } });
  check('chat creates a pending stage proposal', proposal.status === 200 && proposal.data.proposals?.[0]?.status === 'pending');
  check('proposed stage stays unchanged until confirmation', (await request(`/api/candidates/${candidateId}`, { session: manager })).data.stage === 'screening');
  const confirmed = await request(`/api/actions/${proposal.data.proposals[0].id}/confirm`, { method: 'POST', session: manager });
  check('confirm applies the proposed stage', confirmed.status === 200 && (await request(`/api/candidates/${candidateId}`, { session: manager })).data.stage === 'offer');
  const rejectedProposal = await request('/api/chat', { method: 'POST', session: manager, body: { message: 'Move Smoke Candidate to hired' } });
  const rejected = await request(`/api/actions/${rejectedProposal.data.proposals[0].id}/reject`, { method: 'POST', session: manager });
  check('dismiss leaves the candidate unchanged', rejected.status === 200 && (await request(`/api/candidates/${candidateId}`, { session: manager })).data.stage === 'offer');
  const deniedProposal = await request('/api/chat', { method: 'POST', session: recruiter, body: { message: 'Move Smoke Candidate to hired' } });
  check('chat refuses a proposal outside the role permissions', deniedProposal.status === 200 && deniedProposal.data.proposals.length === 0);
  const notesProposal = await request('/api/chat', { method: 'POST', session: manager, body: { message: 'Update notes for Smoke Candidate with Phone screen completed' } });
  check('chat can propose a notes update', notesProposal.data.proposals?.[0]?.field === 'notes');
  const noteApplied = await request(`/api/actions/${notesProposal.data.proposals[0].id}/confirm`, { method: 'POST', session: manager });
  check('confirmed notes proposal is applied', noteApplied.status === 200 && (await request(`/api/candidates/${candidateId}`, { session: manager })).data.notes === 'Phone screen completed');
  const noticeProposal = await request('/api/chat', { method: 'POST', session: manager, body: { message: "Set Smoke Candidate's notice period to 21 days" } });
  check('chat can propose a notice-period update', noticeProposal.data.proposals?.[0]?.field === 'notice_period_days');
  const noticeApplied = await request(`/api/actions/${noticeProposal.data.proposals[0].id}/confirm`, { method: 'POST', session: manager });
  check('confirmed notice proposal is applied', noticeApplied.status === 200 && (await request(`/api/candidates/${candidateId}`, { session: manager })).data.notice_period_days === 21);
  const recruiterNotice = await request('/api/chat', { method: 'POST', session: recruiter, body: { message: "Set Smoke Candidate's notice period to 10 days" } });
  check('recruiter cannot propose a notice-period update', recruiterNotice.data.proposals.length === 0);

  const listedJob = await request('/api/jobs', { session: manager });
  check('role counts include candidate', listedJob.data.find(j => j._id === tempJobId)?.candidateCount === 1);

  const docForm = new FormData();
  docForm.set('title', `${prefix} policy`);
  docForm.set('file', new Blob(['Smoke policy: approved remote work allowance is 20 days.'], { type: 'text/plain' }), 'smoke-policy.txt');
  const document = await request('/api/documents', { method: 'POST', session: manager, form: docForm });
  check('upload and index text document', document.status === 201 && document.data.chunks?.length > 0);
  tempDocumentId = document.data._id;
  check('document list', (await request('/api/documents', { session: manager })).data.some(d => d._id === tempDocumentId));
  check('document detail', (await request(`/api/documents/${tempDocumentId}`, { session: manager })).status === 200);
  check('viewer cannot delete document', (await request(`/api/documents/${tempDocumentId}`, { method: 'DELETE', session: viewer })).status === 403);
  const docAnswer = await request('/api/chat', { method: 'POST', session: manager, body: { message: `What does the ${prefix} policy allow?` } });
  check('chat answers from an uploaded document', docAnswer.status === 200 && /20 days/i.test(docAnswer.data.answer));
  const pdfForm = new FormData();
  pdfForm.set('title', `${prefix} PDF`);
  pdfForm.set('file', new Blob([makePdf('Smoke PDF extraction works.')], { type: 'application/pdf' }), 'smoke.pdf');
  const pdfDocument = await request('/api/documents', { method: 'POST', session: manager, form: pdfForm });
  console.log('PDF upload response:', pdfDocument.status, pdfDocument.data);
  check('PDF upload extracts text', pdfDocument.status === 201 && /Smoke PDF extraction works/.test(pdfDocument.data.content));
  tempPdfId = pdfDocument.data._id;

  const csv = new FormData();
  csv.set('file', new Blob([await readFile(new URL('../sample_data/messy_candidates.csv', import.meta.url))], { type: 'text/csv' }), 'messy_candidates.csv');
  const preview = await request('/api/import/preview', { method: 'POST', session: manager, form: csv });
  check('CSV preview parses importable rows', preview.status === 200 && preview.data.rows?.length > 0);
  const riya = preview.data.rows.find(row => row.email === 'riya.sharma@gmail.com');
  const amit = preview.data.rows.find(row => row.email === 'amit.patel@example.com');
  check('CSV aliases normalize email, name, and immediate notice', riya?.name === 'Riya Sharma' && riya.notice_period_days === 0);
  check('CSV normalizes comma names, tech stages, and week notice', amit?.name === 'Amit Patel' && amit.stage === 'interview' && amit.notice_period_days === 14);
  check('CSV fuzzy-matches a misspelled existing role', preview.data.rows.some(row => row.jobTitle === 'Backend Engineer'));
  const existingTitles = new Set((await request('/api/jobs', { session: manager })).data.map(j => j.title.toLowerCase()));
  for (const row of preview.data.rows || []) if (row.jobTitle && !existingTitles.has(row.jobTitle.toLowerCase())) createdJobTitles.push(row.jobTitle);
  for (const row of preview.data.rows || []) createdEmails.push(row.email);
  const committed = await request('/api/import/commit', { method: 'POST', session: manager, body: {} });
  check('CSV import commits preview', committed.status === 200 && committed.data.imported === preview.data.rows.length);

  const chat = await request('/api/chat', { method: 'POST', session: manager, body: { message: 'What is the role of Karan Singh?' } });
  check('chat returns a concise answer without source IDs', chat.status === 200 && /frontend engineer/i.test(chat.data.answer) && !/\b_id\b|\[[0-9a-f]{24}\]|\bcreatedAt\b/i.test(chat.data.answer));

  check('manager deletes document', (await request(`/api/documents/${tempDocumentId}`, { method: 'DELETE', session: manager })).status === 200);
  tempDocumentId = undefined;
  check('manager deletes PDF document', (await request(`/api/documents/${tempPdfId}`, { method: 'DELETE', session: manager })).status === 200);
  tempPdfId = undefined;
  check('manager deletes role', (await request(`/api/jobs/${tempJobId}`, { method: 'DELETE', session: manager })).status === 200);
  tempJobId = undefined;
  check('candidate is retained but unassigned after role deletion', (await request(`/api/candidates/${candidateId}`, { session: manager })).data.job === null);
  check('manager deletes candidate', (await request(`/api/candidates/${candidateId}`, { method: 'DELETE', session: manager })).status === 200);

  const logout = await request('/api/logout', { method: 'POST', session: manager });
  check('logout', logout.status === 200);
  console.log(`PASS ${passed.length} smoke checks`);
  for (const item of passed) console.log(`✓ ${item}`);
} finally {
  if (createdEmails.length) {
    // Cleanup is manager-authorized via explicit deletion per smoke-created email.
    const manager = await login('manager').catch(() => null);
    if (manager) {
      const candidates = await request('/api/candidates', { session: manager });
      for (const c of candidates.data || []) if (createdEmails.includes(c.email)) await request(`/api/candidates/${c._id}`, { method: 'DELETE', session: manager });
      const jobs = await request('/api/jobs', { session: manager });
      for (const job of jobs.data || []) if (createdJobTitles.includes(job.title)) await request(`/api/jobs/${job._id}`, { method: 'DELETE', session: manager });
      if (tempJobId) await request(`/api/jobs/${tempJobId}`, { method: 'DELETE', session: manager });
      if (tempDocumentId) await request(`/api/documents/${tempDocumentId}`, { method: 'DELETE', session: manager });
      if (tempPdfId) await request(`/api/documents/${tempPdfId}`, { method: 'DELETE', session: manager });
    }
  }
}
