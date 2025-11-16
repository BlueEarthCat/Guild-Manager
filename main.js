const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
// Switch from sqlite DB to file-based storage
const storage = require('./storage');
const axios = require('axios');
const fs = require('fs');

const avatarDir = path.join(__dirname, 'avatars');
if (!fs.existsSync(avatarDir)) fs.mkdirSync(avatarDir);

let mainWindow;
// main uses storage module, 'db' is not used

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    icon: path.join(__dirname, 'assets', 'icon.ico')
  });
  mainWindow.loadFile('index.html');
}

app.whenReady().then(() => {
  createWindow();
  storage.initStorage(['매화검수', '프리스트', '주술사', '뱀파이어헌터', '리퍼']);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
// --- DB 초기화 ---
// Everything is handled by storage.js; no local DB initialization needed
// --- 아바타 다운로드 ---
async function downloadAvatar(ign) {
  try {
    const url = `https://mc-heads.net/avatar/${ign}/128`;
    const filePath = path.join(avatarDir, `${ign}.png`);
    if (fs.existsSync(filePath)) return filePath;

    const response = await axios({ url, method: 'GET', responseType: 'stream' });
    const writer = fs.createWriteStream(filePath);
    response.data.pipe(writer);
    return new Promise((resolve, reject) => {
      writer.on('finish', () => resolve(filePath));
      writer.on('error', reject);
    });
  } catch (err) {
    return path.join(__dirname, 'assets', 'default.png');
  }
}

// --- IPC: 멤버 수정 ---
ipcMain.handle('update-member', async (event, data) => {
  const { id, member, jobs } = data;
  try {
    const res = await storage.updateMember({ id, member, jobs });
    // if old IGN changed, delete old avatar
    if (res && res.oldIgn && res.oldIgn !== member.ign) {
      const oldPath = path.join(avatarDir, `${res.oldIgn}.png`);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      await downloadAvatar(member.ign);
    }
    return { success: true };
  } catch (err) {
    console.error('update-member error', err);
    throw err;
  }
});
// --- IPC: 멤버 추가 ---
ipcMain.handle('add-member', async (event, data) => {
  const { member, jobs } = data;
  try {
    const res = await storage.addMember({ member, jobs });
    await downloadAvatar(member.ign);
    return res;
  } catch (err) {
    console.error('add-member error', err);
    throw err;
  }
});
// --- IPC: 멤버 목록 ---
ipcMain.handle('get-members', async () => {
  try {
    const rows = await storage.getMembers();
    for (let row of rows) {
      // avatar
      const avatarPath = path.join(avatarDir, `${row.ign}.png`);
      if (!fs.existsSync(avatarPath)) {
        row.avatar = await downloadAvatar(row.ign);
      } else {
        row.avatar = avatarPath;
      }

      // 최고 전투력
      const powers = row.job_powers ? row.job_powers.split(',').map(p => parseInt(p) || 0).filter(p => p > 0) : [];
      row.max_power = powers.length > 0 ? Math.max(...powers) : 0;

      // 접속률
      const date = new Date(row.updated_at);
      row.updated_at_formatted = date.toLocaleString('ko-KR', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit'
      }).replace(/\//g, '-').replace(' ', ' ');
      const start = new Date(row.start_date);
      const now = new Date();
      const totalDays = (now - start) / (1000 * 60 * 60 * 24);
      const playedDays = row.play_time_days + (row.play_time_hours / 24);
      row.connect_rate = totalDays > 0 ? ((playedDays / totalDays) * 100).toFixed(1) + '%' : '0%';
    }
    return rows;
  } catch (err) {
    console.error('get-members error', err);
    throw err;
  }
});
// --- IPC: 직업 목록 ---
ipcMain.handle('get-jobs', async () => {
  try {
    const jobs = await storage.getJobs();
    return jobs;
  } catch (err) {
    console.error('Error loading jobs', err);
    throw err;
  }
});

// --- IPC: 멤버 삭제 ---
ipcMain.handle('delete-member', async (event, id) => {
  try {
    const res = await storage.deleteMember(id);
    const avatarPath = path.join(avatarDir, `${res.ign}.png`);
    if (fs.existsSync(avatarPath)) fs.unlinkSync(avatarPath);
    return { changes: res.changes };
  } catch (err) {
    console.error('delete-member error', err);
    throw err;
  }
});