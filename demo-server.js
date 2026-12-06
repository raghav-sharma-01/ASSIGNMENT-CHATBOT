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
function stageLabel(stage) { return stage[0].toUpperCase() + stage.slice(1); }
app.post('/api/chat', (req, res) => {
  const question = String(req.body?.message || '').trim();
  if (!question) return res.status(400).json({ error: 'Type a question.' });
  const q = question.toLowerCase();
  const candidate = candidates.find(c => q.includes(c.email.toLowerCase()) || c.name.split(' ').some(part => part.length > 2 && q.includes(part.toLowerCase())));
  const change = question.match(/(?:move|advance|change)\s+(?:candidate\s+)?(.+?)\s+(?:to|into)\s+(applied|screening|interview|offer|hired|rejected)(?:\s+stage)?[?.!\s]*$/i);
  if (change) {
    const targetName = change[1].trim().toLowerCase();
    const target = candidates.find(c => c.name.toLowerCase() === targetName || c.email.toLowerCase() === targetName);
    if (!target) return res.json({ answer: `I couldn't find a sample candidate named ${change[1].trim()}.`, sources: [], proposals: [] });
    const id = randomUUID();
    const proposal = { id, candidate_id: target._id, candidate: target.name, field: 'stage', old_value: target.stage, new_value: change[2].toLowerCase(), reason: question, status: 'pending' };
    actions.set(id, proposal);
    return res.json({ answer: `I can move ${target.name} from ${stageLabel(target.stage)} to ${stageLabel(proposal.new_value)}. Confirm to apply this demo change.`, sources: [], proposals: [proposal] });
  }
  if (candidate) {
    if (/skill|technology|tech stack|know|proficien/.test(q)) return res.json({ answer: `${candidate.name}'s skills are ${candidate.skills}.`, sources: [], proposals: [] });
    if (/notice|join|available/.test(q)) return res.json({ answer: `${candidate.name} has a ${candidate.notice_period_days}-day notice period${candidate.notice_period_days <= 30 ? ' and can join within 30 days' : ''}.`, sources: [], proposals: [] });
    if (/stage|status|pipeline/.test(q)) return res.json({ answer: `${candidate.name} is at the ${stageLabel(candidate.stage)} stage for ${candidate.job?.title || 'an unassigned role'}.`, sources: [], proposals: [] });
    if (/role|job|position/.test(q)) return res.json({ answer: `${candidate.name} is associated with the ${candidate.job?.title || 'unassigned'} role.`, sources: [], proposals: [] });
    return res.json({ answer: `${candidate.name} is a ${candidate.job?.title || 'candidate'} in ${stageLabel(candidate.stage)}. Skills: ${candidate.skills}. Location: ${candidate.location}. Notice period: ${candidate.notice_period_days} days.`, sources: [], proposals: [] });
  }
  if (/who can join soon|available soon|join soon|notice period|immediate join/.test(q)) {
    const available = candidates.filter(c => c.notice_period_days <= 30).sort((a, b) => a.notice_period_days - b.notice_period_days);
    return res.json({ answer: `Candidates available within 30 days: ${available.map(c => `${c.name} (${c.notice_period_days} days)`).join(', ')}.`, sources: [], proposals: [] });
  }
  const matchedStage = stages.find(s => q.includes(s));
  if (matchedStage && /who|list|candidate|how many|count/.test(q)) {
    const matches = candidates.filter(c => c.stage === matchedStage);
    const answer = /who|list/.test(q) ? `${matches.length} candidates are in ${stageLabel(matchedStage)}: ${matches.map(c => c.name).join(', ')}.` : `There are ${matches.length} candidates in ${stageLabel(matchedStage)}.`;
    return res.json({ answer, sources: [], proposals: [] });
  }
  const matchedJob = jobs.find(j => q.includes(j.title.toLowerCase()));
  if (matchedJob) {
    const matches = candidates.filter(c => c.job?._id === matchedJob._id);
    return res.json({ answer: `${matchedJob.title} has ${matches.length} sample candidates: ${matches.map(c => `${c.name} (${stageLabel(c.stage)})`).join(', ') || 'none'}.`, sources: [], proposals: [] });
  }
  const skillMatches = candidates.filter(c => c.skills.toLowerCase().split(/[,/ ]+/).some(skill => skill.length > 2 && q.includes(skill)));
  if (skillMatches.length) return res.json({ answer: `Matching candidates: ${skillMatches.map(c => `${c.name} (${c.skills})`).join('; ')}.`, sources: [], proposals: [] });
  if (/pipeline|overview|how many candidates|total candidates/.test(q)) {
    const counts = Object.fromEntries(stages.map(s => [stageLabel(s), candidates.filter(c => c.stage === s).length]));
    return res.json({ answer: `There are ${candidates.length} candidates across ${jobs.length} roles. Pipeline: ${Object.entries(counts).filter(([, count]) => count).map(([stage, count]) => `${stage}: ${count}`).join(', ')}.`, sources: [], proposals: [] });
  }
  if (/open roles|job openings|how many roles/.test(q)) return res.json({ answer: `${jobs.filter(j => j.is_open).length} roles are open: ${jobs.filter(j => j.is_open).map(j => j.title).join(', ')}.`, sources: [], proposals: [] });
  const policy = documents.find(d => d.chunks.some(chunk => chunk.toLowerCase().split(/\W+/).some(word => word.length > 3 && q.includes(word))));
  if (policy && /policy|notice|approval|process|joining|offer|hiring/.test(q)) return res.json({ answer: `${policy.title}: ${policy.content}`, sources: [], proposals: [] });
  return res.json({ answer: "I couldn't find that in the sample hiring data. Ask about a candidate, skill, role, pipeline stage, notice period, or hiring policy.", sources: [], proposals: [] });
});
app.post('/api/actions/:id/:decision', (req, res) => {
  const action = actions.get(req.params.id);
  if (!action) return res.status(404).json({ error: 'Proposal not found.' });
  if (action.status !== 'pending') return res.status(409).json({ error: `Already ${action.status}.` });
  const candidate = candidates.find(c => c._id === action.candidate_id);
  if (req.params.decision === 'confirm' && candidate) { candidate[action.field] = action.new_value; candidate.updatedAt = new Date().toISOString(); action.status = 'confirmed'; }
  else action.status = 'rejected';
  res.json(action);
});
app.get('*', (req, res) => res.sendFile(path.join(root, 'public', 'index.html')));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Demo server error.' }); });
const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Hiring Copilot demo listening on port ${port}`));