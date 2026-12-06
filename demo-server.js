import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const root = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const stages = ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected'];
const user = { id: 'demo-manager', username: 'manager', role: 'manager' };
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(root, 'public')));

const jobs = [
  { _id: randomUUID(), title: 'Backend Engineer', department: 'Engineering', location: 'Remote', openings: 2, is_open: true },
  { _id: randomUUID(), title: 'Frontend Engineer', department: 'Engineering', location: 'Bengaluru', openings: 1, is_open: true },
  { _id: randomUUID(), title: 'Product Designer', department: 'Design', location: 'Mumbai', openings: 1, is_open: true },
  { _id: randomUUID(), title: 'Data Analyst', department: 'Analytics', location: 'Remote', openings: 1, is_open: true }
];
const rows = [
  ['Aarav Mehta', 'aarav.mehta@example.com', 0, 'interview', 'Pune', 'Node.js, Express, MongoDB', 4, 15],
  ['Priya Nair', 'priya.nair@example.com', 0, 'screening', 'Kochi', 'Python, Flask, AWS', 3, 0],
  ['Rohan Gupta', 'rohan.gupta@example.com', 0, 'applied', 'Delhi', 'Java, Spring, SQL', 6.5, 60],
  ['Sneha Iyer', 'sneha.iyer@example.com', 1, 'interview', 'Bengaluru', 'React, TypeScript, CSS', 5, 30],
  ['Karan Singh', 'karan.singh@example.com', 1, 'offer', 'Gurugram', 'React, JavaScript, Node.js', 7, 45],
  ['Meera Joshi', 'meera.joshi@example.com', 2, 'screening', 'Mumbai', 'Figma, Research', 4.5, 20],
  ['Vikram Rao', 'vikram.rao@example.com', 3, 'applied', 'Hyderabad', 'SQL, Excel, Python', 2, 7],
  ['Ananya Das', 'ananya.das@example.com', 3, 'interview', 'Kolkata', 'SQL, Tableau', 3.5, 90]
];
const candidates = rows.map(([name, email, j, stage, location, skills, experience_years, notice_period_days]) => ({
  _id: randomUUID(), name, email, job: jobs[j], stage, location, skills, experience_years, notice_period_days, notes: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
}));
const documents = [
  { _id: randomUUID(), title: 'Notice Period & Joining Policy', filename: 'notice-policy.md', content: 'A candidate is available to join soon when notice is 30 days or less. Immediate joiners have 0 days.', chunks: ['A candidate is available to join soon when notice is 30 days or less. Immediate joiners have 0 days.'], createdAt: new Date().toISOString() },
  { _id: randomUUID(), title: 'Hiring Process & Offer Approval', filename: 'hiring-process.md', content: 'Recruiters may move candidates up to Interview. Only a hiring manager may move a candidate to Offer or Hired.', chunks: ['Recruiters may move candidates up to Interview. Only a hiring manager may move a candidate to Offer or Hired.'], createdAt: new Date().toISOString() }
];
const actions = new Map();
const json = (req, res, next) => next();
app.get('/api/me', (req, res) => res.json({ user }));
app.post('/api/login', (req, res) => res.json({ user: { ...user, username: ['manager', 'recruiter', 'viewer'].includes(req.body.username) ? req.body.username : user.username, role: req.body.username === 'viewer' ? 'viewer' : req.body.username === 'recruiter' ? 'recruiter' : 'manager' } }));
app.post('/api/logout', (req, res) => res.json({ ok: true }));
app.get('/api/overview', (req, res) => {
  const counts = Object.fromEntries(stages.map(s => [s, candidates.filter(c => c.stage === s).length]));
  res.json({ stages: counts, jobs: jobs.map(j => ({ ...j })), total: candidates.length, recent: [...candidates].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5), user });
});
app.get('/api/candidates', (req, res) => {
  let list = [...candidates];
  if (stages.includes(req.query.stage)) list = list.filter(c => c.stage === req.query.stage);
  if (req.query.job) list = list.filter(c => c.job?._id === req.query.job);
  if (req.query.q) { const q = String(req.query.q).toLowerCase(); list = list.filter(c => `${c.name} ${c.email} ${c.skills} ${c.location}`.toLowerCase().includes(q)); }
  res.json(list);
});
app.post('/api/candidates', (req, res) => { const c = { _id: randomUUID(), ...req.body, job: jobs.find(j => j._id === req.body.job) || null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; candidates.unshift(c); res.status(201).json(c); });
app.get('/api/candidates/:id', (req, res) => { const c = candidates.find(x => x._id === req.params.id); c ? res.json(c) : res.status(404).json({ error: 'Candidate not found.' }); });
app.put('/api/candidates/:id', (req, res) => { const c = candidates.find(x => x._id === req.params.id); if (!c) return res.status(404).json({ error: 'Candidate not found.' }); Object.assign(c, req.body, { job: jobs.find(j => j._id === req.body.job) || null, updatedAt: new Date().toISOString() }); res.json(c); });
app.patch('/api/candidates/:id/stage', (req, res) => { const c = candidates.find(x => x._id === req.params.id); if (!c) return res.status(404).json({ error: 'Candidate not found.' }); if (!stages.includes(req.body.stage)) return res.status(400).json({ error: 'Unknown stage.' }); c.stage = req.body.stage; c.updatedAt = new Date().toISOString(); res.json(c); });
app.delete('/api/candidates/:id', (req, res) => { const i = candidates.findIndex(x => x._id === req.params.id); if (i >= 0) candidates.splice(i, 1); res.json({ ok: true }); });
app.get('/api/jobs', (req, res) => res.json(jobs.map(j => ({ ...j, candidateCount: candidates.filter(c => c.job?._id === j._id).length }))));
app.post('/api/jobs', (req, res) => { const j = { _id: randomUUID(), openings: 1, is_open: true, ...req.body }; jobs.push(j); res.status(201).json(j); });
app.put('/api/jobs/:id', (req, res) => { const j = jobs.find(x => x._id === req.params.id); if (!j) return res.status(404).json({ error: 'Job not found.' }); Object.assign(j, req.body); res.json(j); });
app.delete('/api/jobs/:id', (req, res) => { const i = jobs.findIndex(x => x._id === req.params.id); if (i >= 0) jobs.splice(i, 1); res.json({ ok: true }); });
app.get('/api/documents', (req, res) => res.json(documents.map(({ content, chunks, ...d }) => d)));
app.get('/api/documents/:id', (req, res) => { const d = documents.find(x => x._id === req.params.id); d ? res.json(d) : res.status(404).json({ error: 'Document not found.' }); });
app.post('/api/documents', (req, res) => { const d = { _id: randomUUID(), title: req.body.title || 'Demo document', filename: 'demo.txt', content: '', chunks: [], createdAt: new Date().toISOString() }; documents.push(d); res.status(201).json(d); });
app.delete('/api/documents/:id', (req, res) => { const i = documents.findIndex(x => x._id === req.params.id); if (i >= 0) documents.splice(i, 1); res.json({ ok: true }); });
app.post('/api/import/preview', (req, res) => res.json({ rows: [], skipped: [], summary: { total: 0, importable: 0, skipped: 0, fixed: 0 } }));
app.post('/api/import/commit', (req, res) => res.json({ imported: 0 }));
app.post('/api/chat', (req, res) => res.json({ answer: `Demo workspace: ${candidates.length} candidates across ${jobs.length} roles.`, sources: [], proposals: [] }));
app.post('/api/actions/:id/:decision', (req, res) => { const a = actions.get(req.params.id); if (a) a.status = req.params.decision === 'confirm' ? 'confirmed' : 'rejected'; res.json(a || { ok: true }); });
app.get('*', (req, res) => res.sendFile(path.join(root, 'public', 'index.html')));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Demo server error.' }); });
const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Hiring Copilot demo listening on port ${port}`));