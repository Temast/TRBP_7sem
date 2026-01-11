const sqlite3 = require('sqlite3').verbose();
const path = require('path');

console.log('=== ПРОВЕРКА БАЗЫ ДАННЫХ ===\n');

// Подключаемся к базе данных
const dbPath = path.join(__dirname, 'data.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Ошибка подключения к БД:', err.message);
    process.exit(1);
  }
  console.log('Подключено к базе данных');
});

// Проверяем таблицы
db.all("SELECT name FROM sqlite_master WHERE type='table'", (err, tables) => {
  if (err) {
    console.error('Ошибка получения таблиц:', err.message);
    return;
  }

  console.log('Таблицы в базе данных:');
  tables.forEach(table => {
    console.log(`  - ${table.name}`);
  });
  console.log('');

  // Проверяем профили обслуживания
  db.all('SELECT * FROM profiles ORDER BY name', (err, profiles) => {
    if (err) {
      console.error('Ошибка получения профилей:', err.message);
      return;
    }

    console.log('Профили обслуживания:');
    profiles.forEach(profile => {
      console.log(`  - ${profile.name}`);
    });
    console.log('');

    // Проверяем менеджеров
    db.all(`
      SELECT m.fullname, p.name as profile_name
      FROM managers m
      LEFT JOIN profiles p ON m.profile_id = p.id
      ORDER BY m.fullname
    `, (err, managers) => {
      if (err) {
        console.error('Ошибка получения менеджеров:', err.message);
        return;
      }

      console.log('Менеджеры:');
      managers.forEach(manager => {
        console.log(`  - ${manager.fullname} (${manager.profile_name})`);
      });
      console.log('');

      // Проверяем клиентов
      db.all(`
        SELECT c.name, c.org_form, m.fullname as manager_name, p.name as profile_name
        FROM clients c
        LEFT JOIN managers m ON c.manager_id = m.id
        LEFT JOIN profiles p ON c.profile_id = p.id
        ORDER BY c.name
      `, (err, clients) => {
        if (err) {
          console.error('Ошибка получения клиентов:', err.message);
          return;
        }

        console.log('Клиенты:');
        clients.forEach(client => {
          const manager = client.manager_name || 'Не назначен';
          console.log(`  - ${client.name} (${client.org_form}) → ${manager} [${client.profile_name}]`);
        });
        console.log('');

        // Закрываем соединение
        db.close((err) => {
          if (err) {
            console.error('Ошибка закрытия БД:', err.message);
          } else {
            console.log('Проверка завершена');
          }
        });
      });
    });
  });
});