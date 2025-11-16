const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, 'data');
const dataFile = path.join(dataDir, 'guild.json');

function ensureDataDir() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir,
    { recursive: true });
}

function nowISO() {
  return new Date().toISOString();
}

function readData() {
  ensureDataDir();
  if (!fs.existsSync(dataFile)) {
    // initialize empty structure
    const init = {
      nextMemberId: 1,
      nextJobTemplateId: 1,
      nextMemberJobId: 1,
      members: [],
      member_jobs: [],
      job_templates: []
    };
    fs.writeFileSync(dataFile, JSON.stringify(init, null, 2));
    return init;
  }
  const raw = fs.readFileSync(dataFile, 'utf8');
  try {
    const parsed = JSON.parse(raw);
    // compatibility: ensure keys
    parsed.nextMemberId = parsed.nextMemberId || 1;
    parsed.nextJobTemplateId = parsed.nextJobTemplateId || 1;
    parsed.nextMemberJobId = parsed.nextMemberJobId || 1;
    parsed.members = parsed.members || [];
    parsed.member_jobs = parsed.member_jobs || [];
    parsed.job_templates = parsed.job_templates || [];
    return parsed;
  } catch (err) {
    throw new Error('Failed to parse data file: ' + err.message);
  }
}

function writeData(data) {
  ensureDataDir();
  const tmp = dataFile + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, dataFile);
}

function initStorage(defaultJobs = []) {
  const data = readData();
  if (!Array.isArray(data.job_templates) || data.job_templates.length === 0) {
    defaultJobs.forEach(job => {
      data.job_templates.push({ id: data.nextJobTemplateId++, job_name: job });
    });
    writeData(data);
  }
}

async function addMember({ member, jobs = [] }) {
  const data = readData();
  // Enforce unique IGN
  if (data.members.some(m => m.ign === member.ign)) {
    throw new Error('IGN already exists');
  }
  const id = data.nextMemberId++;
  const now = nowISO();
  const newMember = {
    id,
    ign: member.ign,
    main_char: member.main_char || '',
    start_date: member.start_date,
    play_time_days: member.play_days || 0,
    play_time_hours: member.play_hours || 0,
    guild_role: member.guild_role || '일반길드원',
    notes: member.notes || '',
    updated_at: now
  };
  data.members.push(newMember);

  jobs.forEach(job => {
    data.member_jobs.push({
      id: data.nextMemberJobId++,
      member_id: id,
      job_name: job.job_name,
      nickname: job.nickname,
      power: job.power || 0
    });
  });

  writeData(data);
  return { id };
}

async function updateMember({ id, member, jobs = [] }) {
  const data = readData();
  const idx = data.members.findIndex(m => m.id === parseInt(id));
  if (idx === -1) throw new Error('Member not found');
  // Enforce unique IGN: allow same IGN for the same id
  const duplicate = data.members.find(m => m.ign === member.ign && m.id !== parseInt(id));
  if (duplicate) throw new Error('IGN already exists');
  const old = data.members[idx];
  const now = nowISO();
  // Update fields
  data.members[idx] = Object.assign({}, old, {
    ign: member.ign,
    main_char: member.main_char || '',
    start_date: member.start_date,
    play_time_days: member.play_days || 0,
    play_time_hours: member.play_hours || 0,
    guild_role: member.guild_role || '일반길드원',
    notes: member.notes || '',
    updated_at: now
  });

  // remove existing member_jobs for this member
  data.member_jobs = data.member_jobs.filter(j => j.member_id !== parseInt(id));

  // add new jobs
  jobs.forEach(job => {
    data.member_jobs.push({
      id: data.nextMemberJobId++,
      member_id: parseInt(id),
      job_name: job.job_name,
      nickname: job.nickname,
      power: job.power || 0
    });
  });

  writeData(data);

  return { success: true, oldIgn: old.ign };
}

async function getMembers() {
  const data = readData();
  const members = JSON.parse(JSON.stringify(data.members));
  const memberJobsMap = {};
  data.member_jobs.forEach(j => {
    memberJobsMap[j.member_id] = memberJobsMap[j.member_id] || [];
    memberJobsMap[j.member_id].push(j);
  });

  // map jobs into the members similar to previous SQL behavior
  const rows = members.map(m => {
    const jobs = memberJobsMap[m.id] || [];
    const job_names = jobs.map(j => j.job_name).join(',');
    const job_nicknames = jobs.map(j => j.nickname).join(',');
    const job_powers = jobs.map(j => j.power).join(',');
    return Object.assign({}, m, {
      job_names: job_names || null,
      job_nicknames: job_nicknames || null,
      job_powers: job_powers || null
    });
  });

  // sort by updated_at desc
  rows.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  return rows;
}

async function getJobs() {
  const data = readData();
  return data.job_templates.map(j => j.job_name);
}

async function deleteMember(id) {
  const data = readData();
  const idx = data.members.findIndex(m => m.id === parseInt(id));
  if (idx === -1) throw new Error('Member not found');
  const member = data.members[idx];
  data.members.splice(idx, 1);
  data.member_jobs = data.member_jobs.filter(j => j.member_id !== parseInt(id));
  writeData(data);
  return { changes: 1, ign: member.ign };
}

module.exports = {
  initStorage,
  addMember,
  updateMember,
  getMembers,
  getJobs,
  deleteMember,
  readData, // exported for debug or tests
  writeData
};
