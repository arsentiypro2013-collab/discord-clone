// Файл для продакшн-запуска
const app = require('./server.js');
const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Сервер запущен на порту ${PORT}`);
    console.log(`📱 Приложение доступно по адресу: http://localhost:${PORT}`);
    console.log(`🌐 Для внешнего доступа: ваш-проект.onrender.com`);
});