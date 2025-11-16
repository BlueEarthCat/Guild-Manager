let jobCounter = 0;
let availableJobs = [];
let editJobs = [];

// --- 수정 모달 열기 ---
async function openEditModal(memberId) {
  const members = await window.api.getMembers();
  const member = members.find(m => m.id === memberId);
  if (!member) return;

  // 기본 정보 채우기
  document.getElementById('edit_id').value = member.id;
  document.getElementById('edit_ign').value = member.ign;
  document.getElementById('edit_main_char').value = member.main_char || '';
  document.getElementById('edit_start_date').value = member.start_date;
  document.getElementById('edit_play_days').value = member.play_time_days;
  document.getElementById('edit_play_hours').value = member.play_time_hours;
  document.getElementById('edit_guild_role').value = member.guild_role;
  document.getElementById('edit_notes').value = member.notes || '';

  // 직업 목록 초기화
  const container = document.getElementById('edit_jobList');
  container.innerHTML = '';
  editJobs = [];

  if (member.job_names) {
    const names = member.job_names.split(',');
    const nicks = member.job_nicknames.split(',');
    const powers = member.job_powers.split(',').map(Number);
    names.forEach((name, i) => {
      addEditJobRow(name, nicks[i] || '', powers[i] || 0);
    });
  } else {
    addEditJobRow();
  }

  document.getElementById('editModal').style.display = 'block';
}

// --- 직업 행 추가 (수정용) ---
function addEditJobRow(job_name = '', nickname = '', power = 0) {
  const div = document.createElement('div');
  div.className = 'job-row';
  div.innerHTML = `
    <select class="job-select">
      ${availableJobs.map(j => `<option ${j===job_name?'selected':''}>${j}</option>`).join('')}
    </select>
    <input type="text" class="job-nick" value="${nickname}" placeholder="직업 닉네임">
    <input type="number" class="job-power" value="${power}" placeholder="전투력" min="0">
    <button type="button" onclick="this.parentElement.remove()">삭제</button>
  `;
  document.getElementById('edit_jobList').appendChild(div);
}

// --- 수정 저장 ---
async function saveEdit() {
  const id = document.getElementById('edit_id').value;
  const jobs = [];
  document.querySelectorAll('#edit_jobList .job-row').forEach(row => {
    const job_name = row.querySelector('.job-select').value;
    const nickname = row.querySelector('.job-nick').value.trim();
    const power = parseInt(row.querySelector('.job-power').value) || 0;
    if (nickname && power >= 0) {
      jobs.push({ job_name, nickname, power });
    }
  });

  const member = {
    ign: document.getElementById('edit_ign').value.trim(),
    main_char: document.getElementById('edit_main_char').value.trim(),
    start_date: document.getElementById('edit_start_date').value,
    play_days: parseFloat(document.getElementById('edit_play_days').value) || 0,
    play_hours: parseFloat(document.getElementById('edit_play_hours').value) || 0,
    guild_role: document.getElementById('edit_guild_role').value.trim(),
    notes: document.getElementById('edit_notes').value.trim()
  };

  if (!member.ign || !member.start_date) {
    alert('닉네임과 시작일은 필수입니다!');
    return;
  }

  await window.api.updateMember({ id, member, jobs });
  closeEditModal();
  loadMembers();
}

// --- 모달 닫기 ---
function closeEditModal() {
  document.getElementById('editModal').style.display = 'none';
}

// --- 테이블 행에 수정 버튼 추가 ---
tr.innerHTML = `
  ...
  <td><small>${m.updated_at_formatted || '-'}</small></td>
  <td><button class="edit-btn" onclick="openEditModal(${m.id})">수정</button></td>
  <td><button class="delete" onclick="deleteMember(${m.id})">삭제</button></td>
`;
async function loadJobs() {
  try {
    availableJobs = await window.api.getJobs();
    if (availableJobs.length === 0) {
    console.warn('직업 목록이 비어있습니다. 데이터 파일을 확인하세요.');
      availableJobs = ['매화검수', '프리스트', '주술사', '뱀파이어헌터', '리퍼']; // fallback
    }
    renderJobInputs();
    console.log('직업 로드 완료:', availableJobs);
  } catch (err) {
    console.error('직업 로드 실패:', err);
  alert('직업 목록을 불러오지 못했습니다. 데이터 파일을 확인하세요.');
  }
}

function renderJobInputs() {
  const container = document.getElementById('jobList');
  container.innerHTML = '';
  jobCounter = 0;
  addJobRow(); // 최소 1개
}

function addJobRow() {
  const div = document.createElement('div');
  div.className = 'job-row';
  div.innerHTML = `
    <select class="job-select">
      ${availableJobs.map(j => `<option>${j}</option>`).join('')}
    </select>
    <input type="text" class="job-nick" placeholder="직업 닉네임">
    <input type="number" class="job-power" placeholder="전투력" min="0">
    <button type="button" onclick="this.parentElement.remove()">삭제</button>
  `;
  document.getElementById('jobList').appendChild(div);
}

async function addMember() {
  const ign = document.getElementById('ign').value.trim();
  if (!ign || !document.getElementById('start_date').value) {
    alert('닉네임과 시작일은 필수입니다!');
    return;
  }

  const jobs = [];
  document.querySelectorAll('.job-row').forEach(row => {
    const job_name = row.querySelector('.job-select').value;
    const nickname = row.querySelector('.job-nick').value.trim();
    const power = parseInt(row.querySelector('.job-power').value) || 0;
    if (nickname && power >= 0) {
      jobs.push({ job_name, nickname, power });
    }
  });

  const member = {
    ign,
    main_char: document.getElementById('main_char').value.trim(),
    start_date: document.getElementById('start_date').value,
    play_days: parseFloat(document.getElementById('play_days').value) || 0,
    play_hours: parseFloat(document.getElementById('play_hours').value) || 0,
    guild_role: document.getElementById('guild_role').value.trim(),
    notes: document.getElementById('notes').value.trim()
  };

  await window.api.addMember({ member, jobs });
  clearForm();
  loadMembers();
}

function clearForm() {
  document.getElementById('ign').value = '';
  document.getElementById('main_char').value = '';
  document.getElementById('start_date').value = '';
  document.getElementById('play_days').value = '';
  document.getElementById('play_hours').value = '';
  document.getElementById('guild_role').value = '일반길드원';
  document.getElementById('notes').value = '';
  renderJobInputs();
}
function formatNumber(num) {
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}// 멤버 목록 로드 수정
async function loadMembers() {
  const members = await window.api.getMembers();
  const tbody = document.querySelector('#memberTable tbody');
  tbody.innerHTML = '';

  members.forEach(m => {
    // 직업 정보 → 작은 표 HTML 생성
    let jobTableHtml = '<div class="job-table"><table><tr><th>직업</th><th>닉</th><th>전투력</th></tr>';
    
    if (m.job_names) {
      const names = m.job_names.split(',');
      const nicks = m.job_nicknames.split(',');
      const powers = m.job_powers.split(',').map(Number).filter(p => !isNaN(p));
      
      names.forEach((name, i) => {
        const nick = nicks[i] || '';
        const power = powers[i] || 0;
        jobTableHtml += `
          <tr>
            <td title="${name}">${name}</td>
            <td title="${nick}">${nick}</td>
            <td><strong>${formatNumber(power)}</strong></td>
          </tr>
        `;
      });
    } else {
      jobTableHtml += '<tr><td colspan="3">없음</td></tr>';
    }
    jobTableHtml += '</table></div>';

    const playTime = `${formatNumber(Math.floor(m.play_time_days))}일 ${formatNumber(Math.floor(m.play_time_hours))}시간`;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><img src="file://${m.avatar.replace(/\\/g, '/')}" width="40" height="40" onerror="this.src='assets/default.png'" class="avatar"></td>
      <td><strong>${m.ign}</strong></td>
      <td>${m.main_char || '-'}</td>
      <td>${m.start_date}</td>
      <td>${playTime}</td>
      <td><strong style="color: #e74c3c;">${formatNumber(m.max_power)}</strong></td>
      <td><span class="rate">${m.connect_rate}</span></td>
      <td>${jobTableHtml}</td>
      <td>${m.guild_role}</td>
      <td><button class="delete" onclick="deleteMember(${m.id})">삭제</button></td>
    `;
    tbody.appendChild(tr);
  });
}

async function deleteMember(id) {
  if (confirm('정말 삭제하시겠습니까?')) {
    await window.api.deleteMember(id);
    loadMembers();
  }
}

// 초기화
loadJobs().then(() => loadMembers());