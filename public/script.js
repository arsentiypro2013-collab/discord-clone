// Клиентский JavaScript код для Render.com
class DiscordClone {
    constructor() {
        this.socket = null;
        this.currentUser = null;
        this.currentChat = null;
        this.users = [];
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        
        this.initializeApp();
    }
    
    initializeApp() {
        this.initializeAuth();
        this.initializeSocket();
        this.initializeChat();
        this.setupEventListeners();
    }
    
    initializeAuth() {
        // Элементы аутентификации
        this.authContainer = document.getElementById('auth-container');
        this.appContainer = document.getElementById('app-container');
        this.loginForm = document.getElementById('login-form');
        this.registerForm = document.getElementById('register-form');
        this.loginButton = document.getElementById('login-button');
        this.registerButton = document.getElementById('register-button');
        this.showRegister = document.getElementById('show-register');
        this.showLogin = document.getElementById('show-login');
        this.loginError = document.getElementById('login-error');
        this.registerError = document.getElementById('register-error');
    }
    
    setupEventListeners() {
        // Обработчики событий аутентификации
        this.showRegister.addEventListener('click', (e) => {
            e.preventDefault();
            this.showAuthForm('register');
        });
        
        this.showLogin.addEventListener('click', (e) => {
            e.preventDefault();
            this.showAuthForm('login');
        });
        
        this.loginButton.addEventListener('click', () => this.login());
        this.registerButton.addEventListener('click', () => this.register());
        
        // Обработка Enter в формах
        document.getElementById('login-email').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.login();
        });
        
        document.getElementById('login-password').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.login();
        });
        
        document.getElementById('register-username').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.register();
        });
        
        document.getElementById('register-email').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.register();
        });
        
        document.getElementById('register-password').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.register();
        });
    }
    
    initializeSocket() {
        this.connectSocket();
    }
    
    connectSocket() {
        try {
            // Подключаемся к текущему origin (работает и на localhost и на Render)
            this.socket = io(window.location.origin, {
                transports: ['websocket', 'polling'],
                timeout: 10000,
                reconnectionAttempts: this.maxReconnectAttempts
            });
            
            this.setupSocketHandlers();
            
        } catch (error) {
            console.error('❌ Ошибка подключения к серверу:', error);
            this.showError('Не удалось подключиться к серверу');
        }
    }
    
    setupSocketHandlers() {
        // Обработчики событий Socket.io
        this.socket.on('connect', () => {
            console.log('✅ Подключено к серверу');
            this.reconnectAttempts = 0;
            this.updateConnectionStatus('connected', '🟢 Подключено');
            
            // Восстанавливаем сессию если пользователь был авторизован
            if (this.currentUser) {
                this.socket.emit('get_users');
            }
        });
        
        this.socket.on('disconnect', (reason) => {
            console.log('❌ Отключено от сервера:', reason);
            this.updateConnectionStatus('disconnected', '🔴 Отключено');
            
            if (reason === 'io server disconnect') {
                // Сервер принудительно отключил
                this.showError('Соединение с сервером потеряно');
            }
        });
        
        this.socket.on('connect_error', (error) => {
            console.error('❌ Ошибка подключения:', error);
            this.updateConnectionStatus('error', '🟡 Ошибка подключения');
            this.reconnectAttempts++;
            
            if (this.reconnectAttempts >= this.maxReconnectAttempts) {
                this.showError('Не удалось подключиться к серверу. Проверьте интернет соединение.');
            }
        });
        
        this.socket.on('reconnecting', (attempt) => {
            console.log(`🔄 Переподключение... Попытка ${attempt}`);
            this.updateConnectionStatus('connecting', `🟡 Переподключение... (${attempt}/${this.maxReconnectAttempts})`);
        });
        
        this.socket.on('reconnect_failed', () => {
            console.error('❌ Не удалось переподключиться');
            this.updateConnectionStatus('error', '🔴 Не удалось подключиться');
            this.showError('Не удалось восстановить соединение с сервером');
        });
        
        // Обработчики приложения
        this.socket.on('register_success', (user) => {
            this.handleAuthSuccess(user);
        });
        
        this.socket.on('register_error', (error) => {
            this.showAuthError('register', error);
        });
        
        this.socket.on('login_success', (user) => {
            this.handleAuthSuccess(user);
        });
        
        this.socket.on('login_error', (error) => {
            this.showAuthError('login', error);
        });
        
        this.socket.on('users_list', (users) => {
            this.handleUsersList(users);
        });
        
        this.socket.on('new_message', (message) => {
            this.handleNewMessage(message);
        });
        
        this.socket.on('message_sent', (message) => {
            this.handleMessageSent(message);
        });
        
        this.socket.on('message_error', (error) => {
            this.showError(`Ошибка отправки: ${error}`);
        });
        
        this.socket.on('messages_history', (messages) => {
            this.handleMessagesHistory(messages);
        });
        
        this.socket.on('messages_error', (error) => {
            this.showError(`Ошибка загрузки сообщений: ${error}`);
        });
        
        this.socket.on('user_online', (user) => {
            this.handleUserStatusChange(user, 'online');
        });
        
        this.socket.on('user_offline', (user) => {
            this.handleUserStatusChange(user, 'offline');
        });
        
        this.socket.on('pong', () => {
            // Пинг-понг для поддержания соединения
        });
    }
    
    initializeChat() {
        // Элементы чата
        this.friendsList = document.getElementById('friends-list');
        this.messagesContainer = document.getElementById('messages-container');
        this.messageInputContainer = document.getElementById('message-input-container');
        this.messageInput = document.getElementById('message-input');
        this.sendButton = document.getElementById('send-button');
        this.chatHeader = document.getElementById('chat-header');
        this.chatAvatar = document.getElementById('chat-avatar');
        this.chatName = document.getElementById('chat-name');
        this.chatStatus = document.getElementById('chat-status');
        this.currentUserPanel = document.getElementById('current-user-panel');
        this.panelUserAvatar = document.getElementById('panel-user-avatar');
        this.panelUserName = document.getElementById('panel-user-name');
        this.panelUserStatus = document.getElementById('panel-user-status');
        this.logoutBtn = document.getElementById('logout-btn');
        this.refreshUsersBtn = document.getElementById('refresh-users');
        this.friendSearch = document.getElementById('friend-search');
        this.connectionStatus = document.getElementById('connection-status');
        
        // Обработчики событий чата
        this.sendButton.addEventListener('click', () => this.sendMessage());
        this.messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });
        
        this.messageInput.addEventListener('input', () => {
            this.adjustTextareaHeight();
        });
        
        this.refreshUsersBtn.addEventListener('click', () => this.refreshUsers());
        this.friendSearch.addEventListener('input', () => this.searchFriends());
        this.logoutBtn.addEventListener('click', () => this.logout());
    }
    
    updateConnectionStatus(status, text) {
        if (this.connectionStatus) {
            const statusMap = {
                'connected': '🟢',
                'disconnected': '🔴', 
                'connecting': '🟡',
                'error': '🔴'
            };
            
            this.connectionStatus.textContent = statusMap[status] || '⚪';
            this.connectionStatus.title = text;
        }
    }
    
    showAuthForm(formType) {
        this.loginForm.style.display = formType === 'login' ? 'block' : 'none';
        this.registerForm.style.display = formType === 'register' ? 'block' : 'none';
        this.clearAuthErrors();
    }
    
    clearAuthErrors() {
        this.loginError.textContent = '';
        this.registerError.textContent = '';
    }
    
    showAuthError(formType, message) {
        const errorElement = formType === 'login' ? this.loginError : this.registerError;
        errorElement.textContent = message;
        
        // Разблокируем кнопки
        this.loginButton.disabled = false;
        this.registerButton.disabled = false;
        this.loginButton.textContent = 'Вход';
        this.registerButton.textContent = 'Продолжить';
    }
    
    showError(message) {
        // Создаем уведомление
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: var(--error);
            color: white;
            padding: 12px 16px;
            border-radius: 4px;
            z-index: 1000;
            max-width: 300px;
        `;
        notification.textContent = message;
        document.body.appendChild(notification);
        
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 5000);
    }
    
    login() {
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value.trim();
        
        if (!email || !password) {
            this.showAuthError('login', 'Заполните все поля');
            return;
        }
        
        this.loginButton.disabled = true;
        this.loginButton.textContent = 'Вход...';
        
        this.socket.emit('login', { email, password });
    }
    
    register() {
        const username = document.getElementById('register-username').value.trim();
        const email = document.getElementById('register-email').value.trim();
        const password = document.getElementById('register-password').value.trim();
        
        if (!username || !email || !password) {
            this.showAuthError('register', 'Заполните все поля');
            return;
        }
        
        if (password.length < 6) {
            this.showAuthError('register', 'Пароль должен быть не менее 6 символов');
            return;
        }
        
        this.registerButton.disabled = true;
        this.registerButton.textContent = 'Регистрация...';
        
        this.socket.emit('register', { username, email, password });
    }
    
    handleAuthSuccess(user) {
        this.currentUser = user;
        
        // Сохраняем пользователя в localStorage
        localStorage.setItem('currentUser', JSON.stringify(user));
        
        // Переключаем интерфейс
        this.authContainer.style.display = 'none';
        this.appContainer.style.display = 'flex';
        
        // Обновляем информацию о пользователе
        this.updateUserPanel();
        
        // Загружаем список пользователей
        this.socket.emit('get_users');
        
        console.log('✅ Авторизация успешна:', user.username);
    }
    
    updateUserPanel() {
        this.panelUserAvatar.textContent = this.currentUser.username.charAt(0).toUpperCase();
        this.panelUserAvatar.style.backgroundColor = this.currentUser.avatarColor;
        this.panelUserName.textContent = this.currentUser.username;
        this.panelUserStatus.textContent = `#${this.currentUser.tag}`;
    }
    
    handleUsersList(users) {
        this.users = users;
        this.renderUsersList(users);
    }
    
    renderUsersList(users) {
        if (users.length === 0) {
            this.friendsList.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">👥</div>
                    <div class="empty-text">Других пользователей пока нет</div>
                    <div class="empty-subtext">Расскажите друзьям о вашем чате!</div>
                </div>
            `;
            return;
        }
        
        this.friendsList.innerHTML = '';
        
        const onlineUsers = users.filter(user => user.status === 'online');
        const offlineUsers = users.filter(user => user.status !== 'online');
        
        if (onlineUsers.length > 0) {
            const onlineCategory = this.createCategory('В сети', onlineUsers.length);
            onlineUsers.forEach(user => {
                onlineCategory.appendChild(this.createUserElement(user));
            });
            this.friendsList.appendChild(onlineCategory);
        }
        
        if (offlineUsers.length > 0) {
            const offlineCategory = this.createCategory('Не в сети', offlineUsers.length);
            offlineUsers.forEach(user => {
                offlineCategory.appendChild(this.createUserElement(user));
            });
            this.friendsList.appendChild(offlineCategory);
        }
    }
    
    createCategory(title, count) {
        const category = document.createElement('div');
        category.className = 'friend-category';
        category.innerHTML = `
            <div class="category-header">
                <span>${title} — ${count}</span>
            </div>
        `;
        return category;
    }
    
    createUserElement(user) {
        const userElement = document.createElement('div');
        userElement.className = 'friend';
        userElement.dataset.userId = user.id;
        
        const statusClass = `friend-${user.status}`;
        
        userElement.innerHTML = `
            <div class="friend-avatar ${statusClass}" style="background-color: ${user.avatarColor}">
                ${user.username.charAt(0).toUpperCase()}
            </div>
            <div class="friend-info">
                <div class="friend-name">${user.username}</div>
                <div class="friend-status">${this.getStatusText(user.status)}</div>
            </div>
        `;
        
        userElement.addEventListener('click', () => {
            this.selectUser(user);
        });
        
        return userElement;
    }
    
    getStatusText(status) {
        const statusMap = {
            'online': 'В сети',
            'idle': 'Не активен',
            'dnd': 'Не беспокоить',
            'offline': 'Не в сети'
        };
        return statusMap[status] || 'Не в сети';
    }
    
    selectUser(user) {
        this.currentChat = user;
        
        // Обновляем активный элемент в списке
        document.querySelectorAll('.friend').forEach(f => f.classList.remove('active'));
        document.querySelector(`[data-user-id="${user.id}"]`).classList.add('active');
        
        // Обновляем заголовок чата
        this.chatAvatar.textContent = user.username.charAt(0).toUpperCase();
        this.chatAvatar.className = `chat-header-avatar friend-${user.status}`;
        this.chatAvatar.style.backgroundColor = user.avatarColor;
        this.chatName.textContent = user.username;
        this.chatStatus.textContent = this.getStatusText(user.status);
        
        // Показываем поле ввода
        this.messageInputContainer.style.display = 'flex';
        
        // Загружаем историю сообщений
        this.socket.emit('get_messages', { otherUserId: user.id });
        
        // Фокусируемся на поле ввода
        setTimeout(() => {
            this.messageInput.focus();
        }, 100);
    }
    
    handleMessagesHistory(messages) {
        this.messagesContainer.innerHTML = '';
        
        if (messages.length === 0) {
            this.messagesContainer.innerHTML = `
                <div class="welcome-message">
                    <div class="welcome-icon">💬</div>
                    <div class="welcome-text">Начните общение с ${this.currentChat.username}</div>
                    <div class="welcome-subtext">Это начало вашей переписки</div>
                </div>
            `;
            return;
        }
        
        // Группируем сообщения по датам
        const groupedMessages = this.groupMessagesByDate(messages);
        
        Object.keys(groupedMessages).forEach(date => {
            const dateDivider = document.createElement('div');
            dateDivider.className = 'message-divider';
            dateDivider.setAttribute('data-date', date);
            this.messagesContainer.appendChild(dateDivider);
            
            groupedMessages[date].forEach(message => {
                this.addMessageToChat(message, message.senderId === this.currentUser.id);
            });
        });
        
        this.scrollToBottom();
    }
    
    groupMessagesByDate(messages) {
        const groups = {};
        
        messages.forEach(message => {
            const date = new Date(message.timestamp).toLocaleDateString('ru-RU', {
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            });
            
            if (!groups[date]) {
                groups[date] = [];
            }
            
            groups[date].push(message);
        });
        
        return groups;
    }
    
    handleNewMessage(message) {
        // Проверяем, относится ли сообщение к текущему чату
        if (this.currentChat && 
            (message.senderId === this.currentChat.id || message.receiverId === this.currentChat.id)) {
            this.addMessageToChat(message, message.senderId === this.currentUser.id);
            this.scrollToBottom();
            
            // Воспроизводим звук уведомления (опционально)
            this.playNotificationSound();
        }
    }
    
    handleMessageSent(message) {
        // Убираем временное сообщение и добавляем постоянное
        const tempMessages = this.messagesContainer.querySelectorAll('[id^="temp-"]');
        tempMessages.forEach(msg => msg.remove());
        
        this.addMessageToChat(message, true);
        this.scrollToBottom();
        this.messageInput.value = '';
        this.adjustTextareaHeight();
    }
    
    addMessageToChat(message, isCurrentUser) {
        // Проверяем, нет ли уже такого сообщения
        const existingMessage = this.messagesContainer.querySelector(`[data-message-id="${message.id}"]`);
        if (existingMessage) return;
        
        const messageElement = document.createElement('div');
        messageElement.className = 'message';
        messageElement.dataset.messageId = message.id;
        
        const sender = isCurrentUser ? this.currentUser : this.users.find(u => u.id === message.senderId);
        if (!sender) return;
        
        const timestamp = new Date(message.timestamp).toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit'
        });
        
        messageElement.innerHTML = `
            <div class="message-avatar" style="background-color: ${sender.avatarColor}">
                ${sender.username.charAt(0).toUpperCase()}
            </div>
            <div class="message-content">
                <div class="message-header">
                    <span class="message-author">${isCurrentUser ? 'Вы' : sender.username}</span>
                    <span class="message-timestamp">${timestamp}</span>
                </div>
                <div class="message-text">${this.escapeHtml(message.text)}</div>
            </div>
        `;
        
        this.messagesContainer.appendChild(messageElement);
    }
    
    sendMessage() {
        const text = this.messageInput.value.trim();
        
        if (!text || !this.currentChat) {
            return;
        }
        
        if (!this.socket.connected) {
            this.showError('Нет соединения с сервером');
            return;
        }
        
        // Добавляем временное сообщение для лучшего UX
        const tempMessage = {
            id: 'temp-' + Date.now(),
            senderId: this.currentUser.id,
            receiverId: this.currentChat.id,
            text: text,
            timestamp: new Date().toISOString()
        };
        
        this.addMessageToChat(tempMessage, true);
        this.scrollToBottom();
        
        // Отправляем на сервер
        this.socket.emit('send_message', {
            receiverId: this.currentChat.id,
            text: text
        });
        
        this.messageInput.value = '';
        this.adjustTextareaHeight();
    }
    
    handleUserStatusChange(user, status) {
        // Обновляем статус пользователя в списке
        const userElement = document.querySelector(`[data-user-id="${user.id}"]`);
        if (userElement) {
            const avatar = userElement.querySelector('.friend-avatar');
            const statusText = userElement.querySelector('.friend-status');
            
            avatar.className = `friend-avatar friend-${status}`;
            statusText.textContent = this.getStatusText(status);
        }
        
        // Если это текущий чат, обновляем заголовок
        if (this.currentChat && this.currentChat.id === user.id) {
            this.chatAvatar.className = `chat-header-avatar friend-${status}`;
            this.chatStatus.textContent = this.getStatusText(status);
        }
    }
    
    refreshUsers() {
        if (this.socket.connected) {
            this.socket.emit('get_users');
            this.showTemporaryMessage('Список пользователей обновлен');
        } else {
            this.showError('Нет соединения с сервером');
        }
    }
    
    searchFriends() {
        const query = this.friendSearch.value.toLowerCase();
        const filteredUsers = this.users.filter(user => 
            user.username.toLowerCase().includes(query)
        );
        this.renderUsersList(filteredUsers);
    }
    
    adjustTextareaHeight() {
        this.messageInput.style.height = 'auto';
        this.messageInput.style.height = Math.min(this.messageInput.scrollHeight, 120) + 'px';
    }
    
    scrollToBottom() {
        this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
    }
    
    playNotificationSound() {
        // Опционально: можно добавить звук уведомления
        try {
            const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+U0/LQeP8AAAkAqP4');
            audio.volume = 0.3;
            audio.play().catch(() => {});
        } catch (e) {
            // Игнорируем ошибки воспроизведения
        }
    }
    
    showTemporaryMessage(message) {
        const tempMsg = document.createElement('div');
        tempMsg.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: var(--primary);
            color: white;
            padding: 8px 16px;
            border-radius: 20px;
            z-index: 1000;
            font-size: 14px;
        `;
        tempMsg.textContent = message;
        document.body.appendChild(tempMsg);
        
        setTimeout(() => {
            document.body.removeChild(tempMsg);
        }, 2000);
    }
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    logout() {
        if (confirm('Вы уверены, что хотите выйти?')) {
            this.socket.disconnect();
            this.currentUser = null;
            localStorage.removeItem('currentUser');
            
            this.appContainer.style.display = 'none';
            this.authContainer.style.display = 'flex';
            this.showAuthForm('login');
            
            // Очищаем формы
            document.getElementById('login-email').value = '';
            document.getElementById('login-password').value = '';
            document.getElementById('register-username').value = '';
            document.getElementById('register-email').value = '';
            document.getElementById('register-password').value = '';
            
            // Переподключаемся
            this.connectSocket();
        }
    }
}

// Запуск приложения когда DOM загружен
document.addEventListener('DOMContentLoaded', () => {
    new DiscordClone();
});

// Обработка ошибок
window.addEventListener('error', (event) => {
    console.error('Global error:', event.error);
});