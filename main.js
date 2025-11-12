const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const axios = require('axios');
const fs = require('fs');

const dbPath = path.join(__dirname, 'db', 'guild.db');
const avatarDir = path.join(__dirname, 'avatars');
if (!fs.existsSync(avatarDir)) fs.mkdirSync(avatarDir);

let mainWindow;
let db;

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
  initDB();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
// --- DB 초기화 ---
function initDB() {
  db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('DB 연결 실패:', err);
      return;
    }

    // 1. 멤버 테이블 (updated_at 포함)
    db.run(`
      CREATE TABLE IF NOT EXISTS members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ign TEXT NOT NULL UNIQUE,
        main_char TEXT,
        start_date TEXT,
        play_time_days REAL DEFAULT 0,
        play_time_hours REAL DEFAULT 0,
        guild_role TEXT DEFAULT '일반길드원',
        notes TEXT,
        updated_at TEXT DEFAULT (datetime('now', 'localtime'))
      )
    `);

    // 2. 직업 템플릿 테이블
    db.run(`
      CREATE TABLE IF NOT EXISTS job_templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_name TEXT NOT NULL UNIQUE
      )
    `, () => {
      // --- 기본 직업 강제 삽입 ---
      const defaultJobs = ['매화검수', '프리스트', '주술사', '뱀파이어헌터', '리퍼'];
      const stmt = db.prepare(`INSERT OR IGNORE INTO job_templates (job_name) VALUES (?)`);
      defaultJobs.forEach(job => stmt.run(job));
      stmt.finalize((err) => {
        if (err) console.error('기본 직업 삽입 실패:', err);
        else console.log('기본 직업 삽입 완료');
      });
    });

    // 3. 멤버별 직업 테이블
    db.run(`
      CREATE TABLE IF NOT EXISTS member_jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        member_id INTEGER,
        job_name TEXT,
        nickname TEXT,
        power INTEGER DEFAULT 0,
        FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE
      )
    `);

    // --- 마이그레이션: 기존 DB에 updated_at 없으면 추가 ---
    db.get("PRAGMA table_info(members)", (err, row) => {
      if (err) return;
      db.get("SELECT name FROM pragma_table_info('members') WHERE name='updated_at'", (err, row) => {
        if (!row) {
          db.run(`ALTER TABLE members ADD COLUMN updated_at TEXT`, () => {
            db.run(`UPDATE members SET updated_at = datetime('now', 'localtime') WHERE updated_at IS NULL`);
          });
        }
      });
    });
  });
};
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
  return new Promise((resolve, reject) => {
    // 1. 기존 IGN 가져오기 (아바타 삭제용)
    db.get(`SELECT ign FROM members WHERE id = ?`, [id], (err, oldRow) => {
      if (err) return reject(err);

      // 2. 멤버 정보 업데이트
      db.run(`
        UPDATE members SET
          ign = ?, main_char = ?, start_date = ?, play_time_days = ?, play_time_hours = ?,
          guild_role = ?, notes = ?, updated_at = datetime('now')
        WHERE id = ?
      `, [
        member.ign, member.main_char, member.start_date,
        member.play_days, member.play_hours, member.guild_role, member.notes, id
      ], function(err) {
        if (err) return reject(err);

        // 3. 기존 직업 삭제
        db.run(`DELETE FROM member_jobs WHERE member_id = ?`, [id], (err) => {
          if (err) return reject(err);

          // 4. 새 직업 삽입
          if (jobs.length > 0) {
            const stmt = db.prepare(`INSERT INTO member_jobs (member_id, job_name, nickname, power) VALUES (?, ?, ?, ?)`);
            jobs.forEach(job => stmt.run([id, job.job_name, job.nickname, job.power]));
            stmt.finalize(async (err) => {
              if (err) reject(err);
              else {
                // 닉네임 바뀌면 아바타 갱신
                if (oldRow.ign !== member.ign) {
                  const oldPath = path.join(avatarDir, `${oldRow.ign}.png`);
                  if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
                  await downloadAvatar(member.ign);
                }
                resolve({ success: true });
              }
            });
          } else {
            downloadAvatar(member.ign).then(() => resolve({ success: true }));
          }
        });
      });
    });
  });
});
// --- IPC: 멤버 추가 ---
ipcMain.handle('add-member', async (event, data) => {
  const { member, jobs } = data;
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT INTO members (ign, main_char, start_date, play_time_days, play_time_hours, guild_role, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [member.ign, member.main_char, member.start_date, member.play_days, member.play_hours, member.guild_role, member.notes],
      function(err) {
        if (err) return reject(err);
        const memberId = this.lastID;

        if (jobs.length > 0) {
          const stmt = db.prepare(`INSERT INTO member_jobs (member_id, job_name, nickname, power) VALUES (?, ?, ?, ?)`);
          jobs.forEach(job => {
            stmt.run([memberId, job.job_name, job.nickname, job.power]);
          });
          stmt.finalize(async (err) => {
            if (err) reject(err);
            else {
              await downloadAvatar(member.ign);
              resolve({ id: memberId });
            }
          });
        } else {
          downloadAvatar(member.ign).then(() => resolve({ id: memberId }));
        }
      }
    );
  });
});
// --- IPC: 멤버 목록 ---
ipcMain.handle('get-members', async () => {
  return new Promise((resolve, reject) => {
    db.all(`
  SELECT 
    m.*,
    GROUP_CONCAT(mj.job_name) as job_names,
    GROUP_CONCAT(mj.nickname) as job_nicknames,
    GROUP_CONCAT(mj.power) as job_powers
  FROM members m
  LEFT JOIN member_jobs mj ON m.id = mj.member_id
  GROUP BY m.id
  ORDER BY m.updated_at DESC
`, [], async (err, rows) => {
  if (err) return reject(err);

      for (let row of rows) {
        // 아바타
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
      resolve(rows);
    });
  });
});
// --- IPC: 직업 목록 ---
ipcMain.handle('get-jobs', () => {
  return new Promise((resolve, reject) => {
    db.all(`SELECT job_name FROM job_templates ORDER BY id`, [], (err, rows) => {
      if (err) {
        console.error('직업 목록 조회 실패:', err);
        reject(err);
      } else {
        const jobs = rows.map(r => r.job_name);
        console.log('직업 목록 로드:', jobs);
        resolve(jobs);
      }
    });
  });
});

// --- IPC: 멤버 삭제 ---
ipcMain.handle('delete-member', async (event, id) => {
  return new Promise((resolve, reject) => {
    db.get(`SELECT ign FROM members WHERE id = ?`, [id], (err, row) => {
      if (err) return reject(err);

      db.run(`DELETE FROM members WHERE id = ?`, [id], function(err) {
        if (err) reject(err);
        else {
          const avatarPath = path.join(avatarDir, `${row.ign}.png`);
          if (fs.existsSync(avatarPath)) fs.unlinkSync(avatarPath);
          resolve({ changes: this.changes });
        }
      });
    });
  });
});