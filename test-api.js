#!/usr/bin/env node

/**
 * Test Suite для Bank Manager API
 * Этот файл содержит примеры запросов для тестирования API
 */

const API_URL = 'http://localhost:3000/api';

// Утилита для выполнения запросов
async function makeRequest(method, endpoint, body = null) {
  const url = `${API_URL}${endpoint}`;
  
  console.log(`\n${method} ${endpoint}`);
  console.log('─'.repeat(50));

  const options = {
    method,
    headers: { 'Content-Type': 'application/json' }
  };

  if (body) {
    options.body = JSON.stringify(body);
    console.log('Отправляемые данные:', JSON.stringify(body, null, 2));
  }

  try {
    const response = await fetch(url, options);
    const data = await response.json();

    console.log(`Статус: ${response.status}`);
    console.log('Ответ:', JSON.stringify(data, null, 2));

    return { status: response.status, data };
  } catch (err) {
    console.error('Ошибка запроса:', err.message);
  }
}

async function runTests() {
  console.log('═'.repeat(50));
  console.log('ТЕСТИРОВАНИЕ BANK MANAGER API');
  console.log('═'.repeat(50));

  // Получить все профили
  await makeRequest('GET', '/profiles');

  // Добавить новый профиль
  const profileRes = await makeRequest('POST', '/profiles', {
    name: 'Управление фондами'
  });
  const profileId = profileRes?.data?.id;

  // Добавить первого менеджера
  console.log('\n\nТЕСТ: Добавление менеджеров');
  const manager1Res = await makeRequest('POST', '/managers', {
    fullname: 'Сергей Иванов',
    profile_id: profileId || '4d5e6f7g-8h9i-0j1k-2l3m-4n5o6p7q8r9s'
  });
  const manager1Id = manager1Res?.data?.id;

  const manager2Res = await makeRequest('POST', '/managers', {
    fullname: 'Мария Петрова',
    profile_id: profileId || '4d5e6f7g-8h9i-0j1k-2l3m-4n5o6p7q8r9s'
  });
  const manager2Id = manager2Res?.data?.id;

  // Получить всех менеджеров
  await makeRequest('GET', '/managers');

  // Получить конкретного менеджера
  if (manager1Id) {
    await makeRequest('GET', `/managers/${manager1Id}`);
  }

  // Обновить менеджера
  if (manager1Id) {
    await makeRequest('PUT', `/managers/${manager1Id}`, {
      fullname: 'Сергей Иванович Иванов',
      profile_id: profileId || '4d5e6f7g-8h9i-0j1k-2l3m-4n5o6p7q8r9s'
    });
  }

  // Добавить клиентов
  console.log('\n\nТЕСТ: Добавление клиентов');
  
  if (manager1Id && profileId) {
    const client1Res = await makeRequest('POST', '/clients', {
      name: 'ООО "Интер-Логистика"',
      org_form: 'ООО',
      profile_id: profileId,
      manager_id: manager1Id
    });
    const client1Id = client1Res?.data?.id;

    const client2Res = await makeRequest('POST', '/clients', {
      name: 'АО "Транс-Компания"',
      org_form: 'АО',
      profile_id: profileId,
      manager_id: manager1Id
    });
    const client2Id = client2Res?.data?.id;

    // Получить всех клиентов
    await makeRequest('GET', '/clients');

    // Обновить клиента
    if (client1Id) {
      await makeRequest('PUT', `/clients/${client1Id}`, {
        name: 'ООО "Интер-Логистика Плюс"',
        org_form: 'ООО',
        profile_id: profileId,
        manager_id: manager1Id
      });
    }

    // Переведенить клиента другому менеджеру
    if (client2Id && manager2Id) {
      console.log('\n\nТЕСТ: Перевод клиента');
      await makeRequest('PUT', `/clients/${client2Id}/transfer`, {
        manager_id: manager2Id
      });
    }

    // Получить менеджера с клиентами после перевода
    if (manager1Id) {
      await makeRequest('GET', `/managers/${manager1Id}`);
    }

    // Удалить клиента
    if (client1Id) {
      console.log('\n\nТЕСТ: Удаление клиента');
      await makeRequest('DELETE', `/clients/${client1Id}`);
    }
  }

  // Тест ошибки: лимит клиентов
  console.log('\n\nТЕСТ: Проверка лимита клиентов');
  if (manager1Id && profileId) {
    // Добавляем клиентов до лимита
    for (let i = 0; i < 12; i++) {
      const res = await makeRequest('POST', '/clients', {
        name: `Клиент ${i + 1}`,
        org_form: 'ООО',
        profile_id: profileId,
        manager_id: manager1Id
      });

      if (res?.status !== 201) {
        console.log('✓ Лимит достигнут, как и ожидалось!');
        break;
      }
    }
  }

  // Тест ошибки: несоответствие профиля
  console.log('\n\nТЕСТ: Проверка несоответствия профиля');
  if (manager1Id) {
    await makeRequest('POST', '/clients', {
      name: 'Тестовый клиент',
      org_form: 'ООО',
      profile_id: '00000000-0000-0000-0000-000000000000', // Неверный профиль
      manager_id: manager1Id
    });
  }

  // Получить менеджера для удаления (если есть клиенты, это должно вызвать ошибку)
  console.log('\n\nТЕСТ: Попытка удаления менеджера с клиентами');
  if (manager1Id) {
    await makeRequest('DELETE', `/managers/${manager1Id}`);
  }

  console.log('\n\n═'.repeat(50));
  console.log('ТЕСТИРОВАНИЕ ЗАВЕРШЕНО');
  console.log('═'.repeat(50));
}

// Запуск тестов
runTests().catch(err => {
  console.error('Ошибка при запуске тестов:', err);
  process.exit(1);
});
