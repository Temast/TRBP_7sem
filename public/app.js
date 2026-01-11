const API_URL = 'http://localhost:3000/api';

// ГЛОБАЛЬНОЕ СОСТОЯНИЕ
const state = {
    currentView: 'managers',
    managers: [],
    clients: [],
    profiles: [],
    currentEditingManager: null,
    currentEditingClient: null
};

// ============ ИНИЦИАЛИЗАЦИЯ ============
document.addEventListener('DOMContentLoaded', () => {
    initEventListeners();
    loadData();
});

function initEventListeners() {
    // Навигация
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', (e) => switchView(e.target.closest('.nav-btn').dataset.view));
    });

    // Менеджеры
    document.getElementById('add-manager-btn').addEventListener('click', openManagerModal);
    document.getElementById('manager-form').addEventListener('submit', handleManagerSubmit);
    document.getElementById('manager-cancel-btn').addEventListener('click', closeManagerModal);

    // Клиенты
    document.getElementById('add-client-btn').addEventListener('click', openClientModal);
    document.getElementById('client-form').addEventListener('submit', handleClientSubmit);
    document.getElementById('client-cancel-btn').addEventListener('click', closeClientModal);
    document.getElementById('edit-client-form').addEventListener('submit', handleEditClientSubmit);
    document.getElementById('edit-client-cancel-btn').addEventListener('click', closeEditClientModal);

    // Профили
    document.getElementById('add-profile-btn').addEventListener('click', openProfileModal);
    document.getElementById('profile-form').addEventListener('submit', handleProfileSubmit);
    document.getElementById('profile-cancel-btn').addEventListener('click', closeProfileModal);

    // Закрытие модалей
    document.querySelectorAll('.modal-close').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.target.closest('.modal').classList.remove('show');
        });
    });

    document.getElementById('manager-details-close-btn').addEventListener('click', () => {
        document.getElementById('manager-details-modal').classList.remove('show');
    });

    // Закрытие модали при клике на фон
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('show');
            }
        });
    });
}

async function loadData() {
    try {
        await Promise.all([
            loadManagers(),
            loadClients(),
            loadProfiles()
        ]);
    } catch (err) {
        showNotification('Ошибка при загрузке данных', 'error');
        console.error('Load data error:', err);
    }
}

async function loadManagers() {
    try {
        const response = await fetch(`${API_URL}/managers`);
        if (!response.ok) throw new Error('Failed to load managers');
        state.managers = await response.json();
        renderManagers();
        updateManagerSelects();
    } catch (err) {
        console.error('Load managers error:', err);
    }
}

async function loadClients() {
    try {
        const response = await fetch(`${API_URL}/clients`);
        if (!response.ok) throw new Error('Failed to load clients');
        state.clients = await response.json();
        renderClients();
    } catch (err) {
        console.error('Load clients error:', err);
    }
}

async function loadProfiles() {
    try {
        const response = await fetch(`${API_URL}/profiles`);
        if (!response.ok) throw new Error('Failed to load profiles');
        state.profiles = await response.json();
        renderProfiles();
        updateProfileSelects();
    } catch (err) {
        console.error('Load profiles error:', err);
    }
}

// ============ НАВИГАЦИЯ ============
function switchView(view) {
    state.currentView = view;

    // Обновляем активную кнопку
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.view === view);
    });

    // Показываем активный раздел
    document.querySelectorAll('.view').forEach(section => {
        section.classList.remove('active');
    });
    document.getElementById(`${view}-view`).classList.add('active');
}

// ============ РЕНДЕРИНГ МЕНЕДЖЕРОВ ============
function renderManagers() {
    const container = document.getElementById('managers-list');

    if (state.managers.length === 0) {
        container.innerHTML = '<div class="loading">Нет менеджеров. Добавьте первого менеджера.</div>';
        return;
    }

    container.innerHTML = state.managers.map(manager => `
        <div class="manager-card">
            <div class="manager-card-header">
                <div class="manager-card-title">${escapeHtml(manager.fullname)}</div>
                <div class="manager-card-id">ID: ${manager.id.substring(0, 8)}</div>
            </div>

            <div class="manager-card-info">
                <div class="info-row">
                    <span class="profile-badge">${escapeHtml(manager.profile_name)}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">Клиентов:</span>
                    <span class="client-count">${manager.client_count} / ${manager.max_clients || 10}</span>
                </div>
            </div>

            <div class="manager-card-actions">
                <button class="btn btn-view btn-sm" onclick="viewManagerDetails('${manager.id}')">
                    👁️ Просмотр
                </button>
                <button class="btn btn-edit btn-sm" onclick="openEditManagerModal('${manager.id}')">
                    ✏️ Редактир.
                </button>
                <button class="btn btn-danger btn-sm" onclick="deleteManager('${manager.id}')">
                    🗑️ Удалить
                </button>
            </div>
        </div>
    `).join('');
}

// ============ МОДАЛЬ МЕНЕДЖЕРА ============
async function openManagerModal() {
    state.currentEditingManager = null;
    document.getElementById('manager-modal-title').textContent = 'Добавить менеджера';
    document.getElementById('manager-form').reset();
    document.getElementById('manager-modal').classList.add('show');
}

async function openEditManagerModal(managerId) {
    const manager = state.managers.find(m => m.id === managerId);
    if (!manager) return;

    state.currentEditingManager = manager;
    document.getElementById('manager-modal-title').textContent = 'Редактировать менеджера';
    document.getElementById('manager-fullname').value = manager.fullname;
    document.getElementById('manager-profile').value = manager.profile_id;
    document.getElementById('manager-max-clients').value = manager.max_clients || 10;
    document.getElementById('manager-modal').classList.add('show');
}

function closeManagerModal() {
    document.getElementById('manager-modal').classList.remove('show');
}

async function handleManagerSubmit(e) {
    e.preventDefault();

    const fullname = document.getElementById('manager-fullname').value.trim();
    const profile_id = document.getElementById('manager-profile').value;
    const max_clients = parseInt(document.getElementById('manager-max-clients').value);

    if (!fullname || !profile_id || !max_clients || max_clients < 1) {
        showNotification('Заполните все поля корректно', 'error');
        return;
    }

    try {
        let response;

        if (state.currentEditingManager) {
            // Обновление
            response = await fetch(`${API_URL}/managers/${state.currentEditingManager.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fullname, profile_id, max_clients })
            });
        } else {
            // Создание
            response = await fetch(`${API_URL}/managers`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fullname, profile_id, max_clients })
            });
        }

        if (!response.ok) {
            const error = await response.json();
            showNotification(error.error || 'Ошибка операции', 'error');
            return;
        }

        showNotification(
            state.currentEditingManager ? 'Менеджер обновлен' : 'Менеджер добавлен',
            'success'
        );

        closeManagerModal();
        await loadManagers();
    } catch (err) {
        showNotification('Ошибка при сохранении менеджера', 'error');
        console.error('Submit manager error:', err);
    }
}

async function viewManagerDetails(managerId) {
    try {
        const response = await fetch(`${API_URL}/managers/${managerId}`);
        if (!response.ok) throw new Error('Failed to load manager details');
        const manager = await response.json();

        const infoDiv = document.getElementById('manager-info');
        infoDiv.innerHTML = `
            <div class="info-row">
                <span class="info-label">ФИО:</span>
                <span>${escapeHtml(manager.fullname)}</span>
            </div>
            <div class="info-row">
                <span class="info-label">ID:</span>
                <span>${manager.id}</span>
            </div>
            <div class="info-row">
                <span class="info-label">Профиль:</span>
                <span class="profile-badge">${escapeHtml(manager.profile_name)}</span>
            </div>
            <div class="info-row">
                <span class="info-label">Клиентов:</span>
                <span>${manager.clients.length} / 10</span>
            </div>
        `;

        const clientsDiv = document.getElementById('clients-for-manager');
        if (manager.clients.length === 0) {
            clientsDiv.innerHTML = '<div class="loading">Нет назначенных клиентов</div>';
        } else {
            clientsDiv.innerHTML = manager.clients.map(client => `
                <div class="client-item">
                    <div class="client-item-name">${escapeHtml(client.name)}</div>
                    <div class="client-item-info">
                        <div>${escapeHtml(client.org_form)}</div>
                        <div>${escapeHtml(client.profile_name)}</div>
                    </div>
                </div>
            `).join('');
        }

        document.getElementById('manager-details-modal').classList.add('show');
    } catch (err) {
        showNotification('Ошибка при загрузке деталей менеджера', 'error');
        console.error('View manager details error:', err);
    }
}

async function deleteManager(managerId) {
    if (!confirm('Вы уверены, что хотите удалить этого менеджера?')) return;

    try {
        const response = await fetch(`${API_URL}/managers/${managerId}`, {
            method: 'DELETE'
        });

        if (!response.ok) {
            const error = await response.json();
            showNotification(error.error || 'Ошибка удаления', 'error');
            return;
        }

        showNotification('Менеджер удален', 'success');
        await loadManagers();
    } catch (err) {
        showNotification('Ошибка при удалении менеджера', 'error');
        console.error('Delete manager error:', err);
    }
}

// ============ РЕНДЕРИНГ КЛИЕНТОВ ============
function renderClients() {
    const tbody = document.getElementById('clients-tbody');

    if (state.clients.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="loading">Нет клиентов. Добавьте первого клиента.</td></tr>';
        return;
    }

    tbody.innerHTML = state.clients.map(client => `
        <tr>
            <td>${escapeHtml(client.name)}</td>
            <td>${escapeHtml(client.org_form)}</td>
            <td><span class="profile-badge">${escapeHtml(client.profile_name)}</span></td>
            <td>${escapeHtml(client.manager_name)}</td>
            <td>
                <div class="table-actions">
                    <button class="btn btn-edit btn-sm" onclick="openEditClientModal('${client.id}')">
                        ✏️ Редактир.
                    </button>
                    <button class="btn btn-success btn-sm" onclick="openTransferClientModal('${client.id}')">
                        ↔️ Перевести
                    </button>
                    <button class="btn btn-danger btn-sm" onclick="deleteClient('${client.id}')">
                        🗑️ Удалить
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

// ============ МОДАЛЬ КЛИЕНТА ============
async function openClientModal() {
    state.currentEditingClient = null;
    document.getElementById('client-modal-title').textContent = 'Добавить клиента';
    document.getElementById('client-form').reset();
    document.getElementById('client-modal').classList.add('show');
}

function closeClientModal() {
    document.getElementById('client-modal').classList.remove('show');
}

async function handleClientSubmit(e) {
    e.preventDefault();

    const name = document.getElementById('client-name').value.trim();
    const org_form = document.getElementById('client-org-form').value.trim();
    const profile_id = document.getElementById('client-profile').value;
    const manager_id = document.getElementById('client-manager').value;

    if (!name || !org_form || !profile_id || !manager_id) {
        showNotification('Заполните все поля', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_URL}/clients`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, org_form, profile_id, manager_id })
        });

        if (!response.ok) {
            const error = await response.json();
            showNotification(error.error || 'Ошибка операции', 'error');
            return;
        }

        showNotification('Клиент добавлен', 'success');
        closeClientModal();
        await loadClients();
        await loadManagers();
    } catch (err) {
        showNotification('Ошибка при добавлении клиента', 'error');
        console.error('Submit client error:', err);
    }
}

async function openEditClientModal(clientId) {
    const client = state.clients.find(c => c.id === clientId);
    if (!client) return;

    state.currentEditingClient = client;
    document.getElementById('edit-client-name').value = client.name;
    document.getElementById('edit-client-org-form').value = client.org_form;
    document.getElementById('edit-client-profile').value = client.profile_id;
    document.getElementById('edit-client-manager').value = client.manager_id;
    document.getElementById('edit-client-modal').classList.add('show');
}

function closeEditClientModal() {
    document.getElementById('edit-client-modal').classList.remove('show');
}

async function handleEditClientSubmit(e) {
    e.preventDefault();

    const name = document.getElementById('edit-client-name').value.trim();
    const org_form = document.getElementById('edit-client-org-form').value.trim();
    const profile_id = document.getElementById('edit-client-profile').value;
    const manager_id = document.getElementById('edit-client-manager').value;

    if (!name || !org_form || !profile_id || !manager_id) {
        showNotification('Заполните все поля', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_URL}/clients/${state.currentEditingClient.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, org_form, profile_id, manager_id })
        });

        if (!response.ok) {
            const error = await response.json();
            showNotification(error.error || 'Ошибка операции', 'error');
            return;
        }

        showNotification('Клиент обновлен', 'success');
        closeEditClientModal();
        await loadClients();
        await loadManagers();
    } catch (err) {
        showNotification('Ошибка при обновлении клиента', 'error');
        console.error('Edit client error:', err);
    }
}

async function openTransferClientModal(clientId) {
    const client = state.clients.find(c => c.id === clientId);
    if (!client) return;

    state.currentEditingClient = client;
    document.getElementById('edit-client-name').value = client.name;
    document.getElementById('edit-client-org-form').value = client.org_form;
    document.getElementById('edit-client-profile').value = client.profile_id;
    document.getElementById('edit-client-manager').value = '';
    document.getElementById('edit-client-modal').classList.add('show');
}

async function deleteClient(clientId) {
    if (!confirm('Вы уверены, что хотите удалить этого клиента?')) return;

    try {
        const response = await fetch(`${API_URL}/clients/${clientId}`, {
            method: 'DELETE'
        });

        if (!response.ok) {
            const error = await response.json();
            showNotification(error.error || 'Ошибка удаления', 'error');
            return;
        }

        showNotification('Клиент удален', 'success');
        await loadClients();
        await loadManagers();
    } catch (err) {
        showNotification('Ошибка при удалении клиента', 'error');
        console.error('Delete client error:', err);
    }
}

// ============ РЕНДЕРИНГ ПРОФИЛЕЙ ============
function renderProfiles() {
    const container = document.getElementById('profiles-list');

    if (state.profiles.length === 0) {
        container.innerHTML = '<div class="loading">Нет профилей</div>';
        return;
    }

    container.innerHTML = state.profiles.map(profile => `
        <div class="profile-item">
            <div class="profile-name">${escapeHtml(profile.name)}</div>
        </div>
    `).join('');
}

// ============ МОДАЛЬ ПРОФИЛЯ ============
async function openProfileModal() {
    document.getElementById('profile-form').reset();
    document.getElementById('profile-modal').classList.add('show');
}

function closeProfileModal() {
    document.getElementById('profile-modal').classList.remove('show');
}

async function handleProfileSubmit(e) {
    e.preventDefault();

    const name = document.getElementById('profile-name').value.trim();

    if (!name) {
        showNotification('Введите название профиля', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_URL}/profiles`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name })
        });

        if (!response.ok) {
            const error = await response.json();
            showNotification(error.error || 'Ошибка операции', 'error');
            return;
        }

        showNotification('Профиль добавлен', 'success');
        closeProfileModal();
        await loadProfiles();
    } catch (err) {
        showNotification('Ошибка при добавлении профиля', 'error');
        console.error('Submit profile error:', err);
    }
}

// ============ УТИЛИТЫ ============
function updateProfileSelects() {
    const profileSelects = [
        'manager-profile',
        'client-profile',
        'edit-client-profile'
    ];

    profileSelects.forEach(selectId => {
        const select = document.getElementById(selectId);
        if (!select) return;

        const currentValue = select.value;
        const options = select.querySelectorAll('option:not(:first-child)');
        options.forEach(opt => opt.remove());

        state.profiles.forEach(profile => {
            const option = document.createElement('option');
            option.value = profile.id;
            option.textContent = profile.name;
            select.appendChild(option);
        });

        select.value = currentValue;
    });

    updateManagerSelects();
}

function updateManagerSelects() {
    const managerSelects = [
        'client-manager',
        'edit-client-manager'
    ];

    managerSelects.forEach(selectId => {
        const select = document.getElementById(selectId);
        if (!select) return;

        const currentValue = select.value;
        const options = select.querySelectorAll('option:not(:first-child)');
        options.forEach(opt => opt.remove());

        state.managers.forEach(manager => {
            const option = document.createElement('option');
            option.value = manager.id;
            const maxClients = manager.max_clients || 10;
            option.textContent = `${manager.fullname} (${manager.profile_name}) - ${manager.client_count}/${maxClients}`;
            option.disabled = manager.client_count >= maxClients;
            select.appendChild(option);
        });

        select.value = currentValue;
    });
}

function showNotification(message, type = 'info') {
    const notification = document.getElementById('notification');
    notification.textContent = message;
    notification.className = `notification show ${type}`;

    setTimeout(() => {
        notification.classList.remove('show');
    }, 4000);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Обновляем селекты профилей при изменении данных
setTimeout(() => {
    document.getElementById('client-profile').addEventListener('change', () => {
        updateManagerSelects();
    });
}, 100);
