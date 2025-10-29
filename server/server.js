const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const server = http.createServer(app);

// Настройка CORS для продакшена
const io = socketIo(server, {
  cors: {
    origin: function (origin, callback) {
      // Разрешаем все origins в разработке, в продакшене - только наш домен
      if (!origin || process.env.NODE_ENV === 'development') return callback(null, true);
      
      const allowedOrigins = [
        'https://your-discord-clone.onrender.com',
        'http://localhost:3000',
        'http://127.0.0.1:3000'
      ];
      
      if (allowedOrigins.indexOf(origin) !== -1) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Хранилище данных (в продакшене используйте базу данных)
let users = [];
let messages = {};
let onlineUsers = new Map();

// Функции для работы с пользователями
function findUserByEmail(email) {
  return users.find(user => user.email === email);
}

function findUserById(id) {
  return users.find(user => user.id === id);
}

function createUser(username, email, password) {
  const hashedPassword = bcrypt.hashSync(password, 10);
  const user = {
    id: uuidv4(),
    username,
    email,
    password: hashedPassword,
    tag: Math.floor(Math.random() * 10000).toString().padStart(4, '0'),
    avatarColor: getRandomColor(),
    friends: [],
    createdAt: new Date().toISOString(),
    status: 'online'
  };
  users.push(user);
  return user;
}

function getRandomColor() {
  const colors = ['#5865f2', '#3ba55c', '#faa81a', '#ed4245', '#eb459e', '#5a65ea'];
  return colors[Math.floor(Math.random() * colors.length)];
}

// Socket.io соединения
io.on('connection', (socket) => {
  console.log('✅ Новый пользователь подключился:', socket.id);

  // Регистрация пользователя
  socket.on('register', async (userData) => {
    try {
      const { username, email, password } = userData;
      
      // Валидация
      if (!username || !email || !password) {
        socket.emit('register_error', 'Все поля обязательны для заполнения');
        return;
      }

      if (password.length < 6) {
        socket.emit('register_error', 'Пароль должен быть не менее 6 символов');
        return;
      }

      // Проверяем, не занята ли почта
      if (findUserByEmail(email)) {
        socket.emit('register_error', 'Эта почта уже используется');
        return;
      }

      // Создаем пользователя
      const user = createUser(username, email, password);
      
      // Сохраняем информацию о подключении
      onlineUsers.set(socket.id, user.id);
      
      socket.emit('register_success', {
        id: user.id,
        username: user.username,
        email: user.email,
        tag: user.tag,
        avatarColor: user.avatarColor
      });

      // Уведомляем других пользователей
      socket.broadcast.emit('user_online', {
        id: user.id,
        username: user.username,
        status: 'online',
        avatarColor: user.avatarColor
      });

      console.log(`✅ Зарегистрирован новый пользователь: ${username}`);

    } catch (error) {
      console.error('❌ Ошибка регистрации:', error);
      socket.emit('register_error', 'Ошибка сервера при регистрации');
    }
  });

  // Вход пользователя
  socket.on('login', async (userData) => {
    try {
      const { email, password } = userData;
      const user = findUserByEmail(email);
      
      if (user && bcrypt.compareSync(password, user.password)) {
        // Сохраняем информацию о подключении
        onlineUsers.set(socket.id, user.id);
        
        socket.emit('login_success', {
          id: user.id,
          username: user.username,
          email: user.email,
          tag: user.tag,
          avatarColor: user.avatarColor
        });

        // Уведомляем других пользователей
        socket.broadcast.emit('user_online', {
          id: user.id,
          username: user.username,
          status: 'online',
          avatarColor: user.avatarColor
        });

        console.log(`✅ Пользователь вошел в систему: ${user.username}`);

      } else {
        socket.emit('login_error', 'Неверная почта или пароль');
      }
    } catch (error) {
      console.error('❌ Ошибка входа:', error);
      socket.emit('login_error', 'Ошибка сервера при входе');
    }
  });

  // Получение списка пользователей
  socket.on('get_users', () => {
    const currentUserId = onlineUsers.get(socket.id);
    const otherUsers = users
      .filter(user => user.id !== currentUserId)
      .map(user => ({
        id: user.id,
        username: user.username,
        tag: user.tag,
        avatarColor: user.avatarColor,
        status: Array.from(onlineUsers.values()).includes(user.id) ? 'online' : 'offline'
      }));
    
    socket.emit('users_list', otherUsers);
  });

  // Отправка сообщения
  socket.on('send_message', (data) => {
    try {
      const { receiverId, text } = data;
      const senderId = onlineUsers.get(socket.id);
      
      if (!senderId) {
        socket.emit('message_error', 'Пользователь не авторизован');
        return;
      }

      if (!text || text.trim().length === 0) {
        socket.emit('message_error', 'Сообщение не может быть пустым');
        return;
      }

      const message = {
        id: uuidv4(),
        senderId,
        receiverId,
        text: text.trim(),
        timestamp: new Date().toISOString()
      };

      // Сохраняем сообщение
      const chatId = [senderId, receiverId].sort().join('_');
      if (!messages[chatId]) messages[chatId] = [];
      messages[chatId].push(message);

      // Отправляем получателю, если он онлайн
      const receiverSocket = findSocketByUserId(receiverId);
      if (receiverSocket) {
        receiverSocket.emit('new_message', message);
      }

      // Подтверждаем отправку отправителю
      socket.emit('message_sent', message);

      console.log(`💬 Сообщение отправлено от ${senderId} к ${receiverId}`);

    } catch (error) {
      console.error('❌ Ошибка отправки сообщения:', error);
      socket.emit('message_error', 'Ошибка отправки сообщения');
    }
  });

  // Получение истории сообщений
  socket.on('get_messages', (data) => {
    try {
      const { otherUserId } = data;
      const currentUserId = onlineUsers.get(socket.id);
      
      if (!currentUserId) {
        socket.emit('messages_error', 'Пользователь не авторизован');
        return;
      }

      const chatId = [currentUserId, otherUserId].sort().join('_');
      const chatMessages = messages[chatId] || [];
      
      socket.emit('messages_history', chatMessages);
    } catch (error) {
      console.error('❌ Ошибка получения сообщений:', error);
      socket.emit('messages_error', 'Ошибка получения сообщений');
    }
  });

  // Пинг для поддержания соединения
  socket.on('ping', () => {
    socket.emit('pong');
  });

  // Отключение пользователя
  socket.on('disconnect', () => {
    const userId = onlineUsers.get(socket.id);
    if (userId) {
      onlineUsers.delete(socket.id);
      
      // Уведомляем других пользователей
      socket.broadcast.emit('user_offline', {
        id: userId,
        status: 'offline'
      });
      
      console.log(`❌ Пользователь отключился: ${socket.id}`);
    }
  });
});

// Вспомогательная функция для поиска socket по ID пользователя
function findSocketByUserId(userId) {
  for (let [socketId, uid] of onlineUsers.entries()) {
    if (uid === userId) {
      return io.sockets.sockets.get(socketId);
    }
  }
  return null;
}

// Маршруты
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.get('/api/status', (req, res) => {
  res.json({ 
    status: 'ok', 
    users: users.length,
    online: onlineUsers.size,
    messages: Object.keys(messages).length
  });
});

app.get('/api/users', (req, res) => {
  res.json(users.map(user => ({
    id: user.id,
    username: user.username,
    tag: user.tag,
    avatarColor: user.avatarColor
  })));
});

// Обработка 404
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Страница не найдена' });
});

// Обработка ошибок
app.use((error, req, res, next) => {
  console.error('❌ Ошибка сервера:', error);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

module.exports = server;