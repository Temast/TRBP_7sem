const express = require('express');
const cors = require('cors');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { initDatabase, runQuery, getQuery, allQuery } = require('./database');

const app = express();
const PORT = 3000;
const MAX_CLIENTS_PER_MANAGER = 10;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Инициализация БД при старте
let dbReady = false;

initDatabase()
  .then(() => {
    dbReady = true;
    console.log('Database initialized successfully');
  })
  .catch(err => {
    console.error('Database initialization error:', err);
    process.exit(1);
  });

// ============ ПРОФИЛИ ============

// Получить все профили
app.get('/api/profiles', async (req, res) => {
  try {
    const profiles = await allQuery('SELECT * FROM profiles ORDER BY name');
    res.json(profiles);
  } catch (err) {
    console.error('Error fetching profiles:', err);
    res.status(500).json({ error: 'Failed to fetch profiles' });
  }
});

// Добавить новый профиль
app.post('/api/profiles', async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Profile name is required' });
    }

    // Проверим, нет ли дубликата
    const existing = await getQuery('SELECT id FROM profiles WHERE name = ?', [name]);
    if (existing) {
      return res.status(400).json({ error: 'Profile with this name already exists' });
    }

    const id = uuidv4();
    await runQuery('INSERT INTO profiles (id, name) VALUES (?, ?)', [id, name]);

    res.status(201).json({ id, name });
  } catch (err) {
    console.error('Error creating profile:', err);
    res.status(500).json({ error: 'Failed to create profile' });
  }
});

// ============ МЕНЕДЖЕРЫ ============

// Получить всех менеджеров
app.get('/api/managers', async (req, res) => {
  try {
    const managers = await allQuery(`
      SELECT m.*, p.name as profile_name FROM managers m
      LEFT JOIN profiles p ON m.profile_id = p.id
      ORDER BY m.fullname
    `);

    // Для каждого менеджера получаем количество его клиентов
    const managersWithClientCount = await Promise.all(
      managers.map(async (manager) => {
        const result = await getQuery(
          'SELECT COUNT(*) as count FROM clients WHERE manager_id = ?',
          [manager.id]
        );
        return {
          ...manager,
          client_count: result.count
        };
      })
    );

    res.json(managersWithClientCount);
  } catch (err) {
    console.error('Error fetching managers:', err);
    res.status(500).json({ error: 'Failed to fetch managers' });
  }
});

// Получить менеджера с его клиентами
app.get('/api/managers/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const manager = await getQuery(`
      SELECT m.*, p.name as profile_name FROM managers m
      LEFT JOIN profiles p ON m.profile_id = p.id
      WHERE m.id = ?
    `, [id]);

    if (!manager) {
      return res.status(404).json({ error: 'Manager not found' });
    }

    const clients = await allQuery(`
      SELECT c.*, p.name as profile_name FROM clients c
      LEFT JOIN profiles p ON c.profile_id = p.id
      WHERE c.manager_id = ?
      ORDER BY c.name
    `, [id]);

    res.json({
      ...manager,
      clients
    });
  } catch (err) {
    console.error('Error fetching manager:', err);
    res.status(500).json({ error: 'Failed to fetch manager' });
  }
});

// Добавить нового менеджера
app.post('/api/managers', async (req, res) => {
  try {
    const { fullname, profile_id, max_clients } = req.body;

    if (!fullname || !fullname.trim() || !profile_id) {
      return res.status(400).json({ error: 'Manager name and profile are required' });
    }

    const maxClients = max_clients && max_clients > 0 ? max_clients : 10;

    // Проверим наличие профиля
    const profile = await getQuery('SELECT id FROM profiles WHERE id = ?', [profile_id]);
    if (!profile) {
      return res.status(400).json({ error: 'Profile not found' });
    }

    const id = uuidv4();
    await runQuery(
      'INSERT INTO managers (id, fullname, profile_id, max_clients) VALUES (?, ?, ?, ?)',
      [id, fullname, profile_id, maxClients]
    );

    const profileData = await getQuery('SELECT name FROM profiles WHERE id = ?', [profile_id]);

    res.status(201).json({
      id,
      fullname,
      profile_id,
      profile_name: profileData.name,
      max_clients: maxClients,
      client_count: 0,
      created_at: new Date().toISOString()
    });
  } catch (err) {
    console.error('Error creating manager:', err);
    res.status(500).json({ error: 'Failed to create manager' });
  }
});

// Обновить менеджера
app.put('/api/managers/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { fullname, profile_id, max_clients } = req.body;

    if (!fullname || !fullname.trim() || !profile_id) {
      return res.status(400).json({ error: 'Manager name and profile are required' });
    }

    const maxClients = max_clients && max_clients > 0 ? max_clients : 10;

    // Проверим наличие менеджера
    const manager = await getQuery('SELECT * FROM managers WHERE id = ?', [id]);
    if (!manager) {
      return res.status(404).json({ error: 'Manager not found' });
    }

    // Проверим наличие профиля
    const profile = await getQuery('SELECT id FROM profiles WHERE id = ?', [profile_id]);
    if (!profile) {
      return res.status(400).json({ error: 'Profile not found' });
    }

    // Если меняем профиль, проверим, могут ли все клиенты работать с новым профилем
    if (profile_id !== manager.profile_id) {
      const clientsWithDifferentProfile = await getQuery(
        'SELECT COUNT(*) as count FROM clients WHERE manager_id = ? AND profile_id != ?',
        [id, profile_id]
      );

      if (clientsWithDifferentProfile.count > 0) {
        return res.status(400).json({
          error: 'Cannot change profile: manager has clients that require different profile'
        });
      }
    }

    // Проверим, что новый лимит клиентов не меньше текущего количества клиентов
    const clientCount = await getQuery(
      'SELECT COUNT(*) as count FROM clients WHERE manager_id = ?',
      [id]
    );

    if (clientCount.count > maxClients) {
      return res.status(400).json({
        error: `Cannot set max_clients to ${maxClients}: manager currently has ${clientCount.count} clients`
      });
    }

    await runQuery(
      'UPDATE managers SET fullname = ?, profile_id = ?, max_clients = ? WHERE id = ?',
      [fullname, profile_id, maxClients, id]
    );

    const profileData = await getQuery('SELECT name FROM profiles WHERE id = ?', [profile_id]);

    res.json({
      id,
      fullname,
      profile_id,
      profile_name: profileData.name,
      max_clients: maxClients,
      created_at: manager.created_at
    });
  } catch (err) {
    console.error('Error updating manager:', err);
    res.status(500).json({ error: 'Failed to update manager' });
  }
});

// Удалить менеджера
app.delete('/api/managers/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Проверим наличие менеджера
    const manager = await getQuery('SELECT * FROM managers WHERE id = ?', [id]);
    if (!manager) {
      return res.status(404).json({ error: 'Manager not found' });
    }

    // Проверим, нет ли у менеджера клиентов
    const clientCount = await getQuery(
      'SELECT COUNT(*) as count FROM clients WHERE manager_id = ?',
      [id]
    );

    if (clientCount.count > 0) {
      return res.status(400).json({
        error: 'Cannot delete manager: has assigned clients'
      });
    }

    await runQuery('DELETE FROM managers WHERE id = ?', [id]);

    res.json({ message: 'Manager deleted successfully' });
  } catch (err) {
    console.error('Error deleting manager:', err);
    res.status(500).json({ error: 'Failed to delete manager' });
  }
});

// ============ КЛИЕНТЫ ============

// Получить всех клиентов
app.get('/api/clients', async (req, res) => {
  try {
    const clients = await allQuery(`
      SELECT c.*, p.name as profile_name, m.fullname as manager_name
      FROM clients c
      LEFT JOIN profiles p ON c.profile_id = p.id
      LEFT JOIN managers m ON c.manager_id = m.id
      ORDER BY c.name
    `);

    res.json(clients);
  } catch (err) {
    console.error('Error fetching clients:', err);
    res.status(500).json({ error: 'Failed to fetch clients' });
  }
});

// Добавить клиента менеджеру
app.post('/api/clients', async (req, res) => {
  try {
    const { name, org_form, profile_id, manager_id } = req.body;

    if (!name || !org_form || !profile_id || !manager_id) {
      return res.status(400).json({ error: 'All client fields are required' });
    }

    // Проверим наличие менеджера
    const manager = await getQuery('SELECT * FROM managers WHERE id = ?', [manager_id]);
    if (!manager) {
      return res.status(400).json({ error: 'Manager not found' });
    }

    // Проверим наличие профиля
    const profile = await getQuery('SELECT * FROM profiles WHERE id = ?', [profile_id]);
    if (!profile) {
      return res.status(400).json({ error: 'Profile not found' });
    }

    // Проверим, может ли менеджер работать с этим профилем
    if (manager.profile_id !== profile_id) {
      return res.status(400).json({
        error: `Manager profile mismatch. Manager works with: ${(await getQuery('SELECT name FROM profiles WHERE id = ?', [manager.profile_id])).name}`
      });
    }

    // Проверим количество клиентов менеджера
    const clientCount = await getQuery(
      'SELECT COUNT(*) as count FROM clients WHERE manager_id = ?',
      [manager_id]
    );

    if (clientCount.count >= manager.max_clients) {
      return res.status(400).json({
        error: `Manager has reached maximum client limit (${manager.max_clients})`
      });
    }

    const id = uuidv4();
    await runQuery(
      'INSERT INTO clients (id, name, org_form, profile_id, manager_id) VALUES (?, ?, ?, ?, ?)',
      [id, name, org_form, profile_id, manager_id]
    );

    res.status(201).json({
      id,
      name,
      org_form,
      profile_id,
      profile_name: profile.name,
      manager_id,
      manager_name: manager.fullname,
      created_at: new Date().toISOString()
    });
  } catch (err) {
    console.error('Error creating client:', err);
    res.status(500).json({ error: 'Failed to create client' });
  }
});

// Обновить клиента
app.put('/api/clients/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, org_form, profile_id, manager_id } = req.body;

    if (!name || !org_form) {
      return res.status(400).json({ error: 'Client name and org form are required' });
    }

    // Получим текущего клиента
    const client = await getQuery('SELECT * FROM clients WHERE id = ?', [id]);
    if (!client) {
      return res.status(404).json({ error: 'Client not found' });
    }

    // Если меняется менеджер или профиль, проверим ограничения
    const newManagerId = manager_id || client.manager_id;
    const newProfileId = profile_id || client.profile_id;

    // Проверим наличие нового менеджера
    const newManager = await getQuery('SELECT * FROM managers WHERE id = ?', [newManagerId]);
    if (!newManager) {
      return res.status(400).json({ error: 'Manager not found' });
    }

    // Проверим наличие профиля
    const profile = await getQuery('SELECT * FROM profiles WHERE id = ?', [newProfileId]);
    if (!profile) {
      return res.status(400).json({ error: 'Profile not found' });
    }

    // Проверим соответствие профиля менеджера
    if (newManager.profile_id !== newProfileId) {
      return res.status(400).json({
        error: `Manager profile mismatch. Manager works with: ${(await getQuery('SELECT name FROM profiles WHERE id = ?', [newManager.profile_id])).name}`
      });
    }

    // Если менеджер меняется, проверим лимит клиентов
    if (newManagerId !== client.manager_id) {
      const clientCount = await getQuery(
        'SELECT COUNT(*) as count FROM clients WHERE manager_id = ?',
        [newManagerId]
      );

      if (clientCount.count >= MAX_CLIENTS_PER_MANAGER) {
        return res.status(400).json({
          error: `Target manager has reached maximum client limit (${MAX_CLIENTS_PER_MANAGER})`
        });
      }
    }

    await runQuery(
      'UPDATE clients SET name = ?, org_form = ?, profile_id = ?, manager_id = ? WHERE id = ?',
      [name, org_form, newProfileId, newManagerId, id]
    );

    res.json({
      id,
      name,
      org_form,
      profile_id: newProfileId,
      profile_name: profile.name,
      manager_id: newManagerId,
      manager_name: newManager.fullname,
      created_at: client.created_at
    });
  } catch (err) {
    console.error('Error updating client:', err);
    res.status(500).json({ error: 'Failed to update client' });
  }
});

// Удалить клиента
app.delete('/api/clients/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const client = await getQuery('SELECT * FROM clients WHERE id = ?', [id]);
    if (!client) {
      return res.status(404).json({ error: 'Client not found' });
    }

    await runQuery('DELETE FROM clients WHERE id = ?', [id]);

    res.json({ message: 'Client deleted successfully' });
  } catch (err) {
    console.error('Error deleting client:', err);
    res.status(500).json({ error: 'Failed to delete client' });
  }
});

// Перевести клиента другому менеджеру
app.put('/api/clients/:id/transfer', async (req, res) => {
  try {
    const { id } = req.params;
    const { manager_id } = req.body;

    if (!manager_id) {
      return res.status(400).json({ error: 'Target manager_id is required' });
    }

    const client = await getQuery('SELECT * FROM clients WHERE id = ?', [id]);
    if (!client) {
      return res.status(404).json({ error: 'Client not found' });
    }

    const newManager = await getQuery('SELECT * FROM managers WHERE id = ?', [manager_id]);
    if (!newManager) {
      return res.status(400).json({ error: 'Target manager not found' });
    }

    // Проверим соответствие профилей
    if (newManager.profile_id !== client.profile_id) {
      return res.status(400).json({
        error: `Client profile mismatch. Client requires: ${(await getQuery('SELECT name FROM profiles WHERE id = ?', [client.profile_id])).name}, but manager works with: ${(await getQuery('SELECT name FROM profiles WHERE id = ?', [newManager.profile_id])).name}`
      });
    }

    // Проверим лимит клиентов
    const clientCount = await getQuery(
      'SELECT COUNT(*) as count FROM clients WHERE manager_id = ?',
      [manager_id]
    );

    if (clientCount.count >= MAX_CLIENTS_PER_MANAGER) {
      return res.status(400).json({
        error: `Target manager has reached maximum client limit (${MAX_CLIENTS_PER_MANAGER})`
      });
    }

    const oldManager = await getQuery('SELECT * FROM managers WHERE id = ?', [client.manager_id]);

    await runQuery(
      'UPDATE clients SET manager_id = ? WHERE id = ?',
      [manager_id, id]
    );

    res.json({
      message: 'Client transferred successfully',
      client: {
        id,
        name: client.name,
        org_form: client.org_form,
        profile_id: client.profile_id,
        manager_id: manager_id,
        old_manager_name: oldManager.fullname,
        new_manager_name: newManager.fullname
      }
    });
  } catch (err) {
    console.error('Error transferring client:', err);
    res.status(500).json({ error: 'Failed to transfer client' });
  }
});

// Запуск сервера
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
