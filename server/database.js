const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DB_PATH = path.join(__dirname, '../data.db');

let db = null;

function initDatabase() {
  return new Promise((resolve, reject) => {
    db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) {
        reject(err);
      } else {
        console.log('Connected to SQLite database');
        createTables().then(resolve).catch(reject);
      }
    });
  });
}

function createTables() {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // Таблица профилей обслуживания
      db.run(`
        CREATE TABLE IF NOT EXISTS profiles (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE
        )
      `);

      // Таблица менеджеров
      db.run(`
        CREATE TABLE IF NOT EXISTS managers (
          id TEXT PRIMARY KEY,
          fullname TEXT NOT NULL,
          profile_id TEXT NOT NULL,
          max_clients INTEGER DEFAULT 10,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (profile_id) REFERENCES profiles(id)
        )
      `);

      // Таблица клиентов-юрлиц
      db.run(`
        CREATE TABLE IF NOT EXISTS clients (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          org_form TEXT NOT NULL,
          profile_id TEXT NOT NULL,
          manager_id TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (profile_id) REFERENCES profiles(id),
          FOREIGN KEY (manager_id) REFERENCES managers(id) ON DELETE CASCADE
        )
      `, (err) => {
        if (err) {
          reject(err);
        } else {
          // Добавляем поле max_clients, если его нет (миграция)
          db.run(`ALTER TABLE managers ADD COLUMN max_clients INTEGER DEFAULT 10`, (err) => {
            // Игнорируем ошибку, если колонка уже существует
            console.log('Migration completed: max_clients column added');
            // Добавляем начальные профили, если таблица пуста
            seedProfiles().then(resolve).catch(reject);
          });
        }
      });
    });
  });
}

function seedProfiles() {
  return new Promise((resolve, reject) => {
    db.all('SELECT COUNT(*) as count FROM profiles', (err, rows) => {
      if (err) {
        reject(err);
      } else if (rows[0].count === 0) {
        const defaultProfiles = [
          'Страхование жизни',
          'Страхование имущества',
          'Кредитование',
          'Лизинг',
          'Факторинг'
        ];

        let completed = 0;
        defaultProfiles.forEach(profile => {
          db.run(
            'INSERT INTO profiles (id, name) VALUES (?, ?)',
            [uuidv4(), profile],
            (err) => {
              if (err) reject(err);
              completed++;
              if (completed === defaultProfiles.length) resolve();
            }
          );
        });
      } else {
        resolve();
      }
    });
  });
}

// Функция для выполнения запросов
function runQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) {
        reject(err);
      } else {
        resolve({ id: this.lastID, changes: this.changes });
      }
    });
  });
}

// Функция для получения одной строки
function getQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

// Функция для получения всех строк
function allQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows || []);
      }
    });
  });
}

module.exports = {
  initDatabase,
  runQuery,
  getQuery,
  allQuery,
  getDb: () => db
};
