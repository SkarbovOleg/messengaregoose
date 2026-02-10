class GitHubMessenger {
    constructor() {
        this.githubToken = '';
        this.username = 'Пользователь';
        this.chatId = 'github-messenger';
        this.gistId = null;
        this.messages = [];
        this.autoUpdateInterval = null;
        this.isAutoUpdate = true;
        
        this.init();
    }

    init() {
        this.loadSettings();
        this.setupEventListeners();
        this.updateUI();
        
        // Проверяем наличие токена при загрузке
        if (this.githubToken) {
            this.startChat();
        }
    }

    setupEventListeners() {
        // Кнопка начала чата
        document.getElementById('startChatBtn').addEventListener('click', () => {
            this.saveSettings();
            this.startChat();
        });

        // Поделиться настройками
        document.getElementById('shareBtn').addEventListener('click', () => {
            this.shareSettings();
        });

        // Отправка сообщения
        document.getElementById('sendBtn').addEventListener('click', () => {
            this.sendMessage();
        });

        document.getElementById('messageInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });

        // Управление чатом
        document.getElementById('refreshBtn').addEventListener('click', () => {
            this.loadMessages();
        });

        document.getElementById('clearBtn').addEventListener('click', () => {
            this.clearChat();
        });

        document.getElementById('backBtn').addEventListener('click', () => {
            this.showSetupPanel();
        });

        // Автообновление
        document.getElementById('autoUpdateStatus').addEventListener('click', () => {
            this.toggleAutoUpdate();
        });
    }

    async startChat() {
        this.githubToken = document.getElementById('githubToken').value.trim();
        this.username = document.getElementById('username').value.trim() || 'Пользователь';
        this.chatId = document.getElementById('chatId').value.trim() || 'github-messenger';

        if (!this.githubToken) {
            this.showToast('Введите GitHub Token!');
            return;
        }

        try {
            // Пробуем найти существующий gist
            await this.findOrCreateGist();
            
            // Загружаем сообщения
            await this.loadMessages();
            
            // Показываем чат
            this.showChatPanel();
            
            // Запускаем автообновление
            this.startAutoUpdate();
            
            this.showToast('Чат готов! Сообщения хранятся в GitHub Gist');
        } catch (error) {
            this.showToast(`Ошибка: ${error.message}`);
            console.error('Chat error:', error);
        }
    }

    async findOrCreateGist() {
        try {
            // Проверяем существующий gist
            const gists = await this.fetchGists();
            const existingGist = gists.find(gist => 
                gist.description && gist.description.includes(`chat-${this.chatId}`)
            );

            if (existingGist) {
                this.gistId = existingGist.id;
                this.showToast('Подключен к существующему чату');
            } else {
                // Создаем новый gist
                await this.createGist();
                this.showToast('Создан новый чат');
            }
        } catch (error) {
            throw new Error('Не удалось создать/найти чат');
        }
    }

    async createGist() {
        const gistData = {
            description: `GitHub Messenger Chat - ${this.chatId}`,
            public: false,
            files: {
                [`chat-${this.chatId}.json`]: {
                    content: JSON.stringify({
                        chatId: this.chatId,
                        createdAt: new Date().toISOString(),
                        messages: []
                    }, null, 2)
                }
            }
        };

        const response = await fetch('https://api.github.com/gists', {
            method: 'POST',
            headers: this.getHeaders(),
            body: JSON.stringify(gistData)
        });

        if (!response.ok) throw new Error('Ошибка создания Gist');
        
        const gist = await response.json();
        this.gistId = gist.id;
    }

    async loadMessages() {
        if (!this.gistId) return;

        try {
            const response = await fetch(`https://api.github.com/gists/${this.gistId}`, {
                headers: this.getHeaders()
            });

            if (!response.ok) throw new Error('Ошибка загрузки сообщений');

            const gist = await response.json();
            const content = gist.files[`chat-${this.chatId}.json`].content;
            const chatData = JSON.parse(content);
            
            this.messages = chatData.messages || [];
            this.renderMessages();
            
            this.updateStatus(`Загружено сообщений: ${this.messages.length}`);
        } catch (error) {
            this.showToast('Ошибка загрузки сообщений');
        }
    }

    async sendMessage() {
        const input = document.getElementById('messageInput');
        const text = input.value.trim();

        if (!text) return;

        const message = {
            id: Date.now(),
            username: this.username,
            text: text,
            timestamp: new Date().toLocaleTimeString([], { 
                hour: '2-digit', 
                minute: '2-digit' 
            }),
            date: new Date().toISOString()
        };

        this.messages.push(message);
        input.value = '';

        try {
            await this.saveMessages();
            this.renderMessages();
            this.showToast('Сообщение отправлено!');
        } catch (error) {
            this.showToast('Ошибка отправки');
            this.messages.pop(); // Удаляем если ошибка
        }
    }

    async saveMessages() {
        const chatData = {
            chatId: this.chatId,
            updatedAt: new Date().toISOString(),
            messages: this.messages
        };

        const gistData = {
            description: `GitHub Messenger Chat - ${this.chatId} (${this.messages.length} сообщений)`,
            files: {
                [`chat-${this.chatId}.json`]: {
                    content: JSON.stringify(chatData, null, 2)
                }
            }
        };

        const response = await fetch(`https://api.github.com/gists/${this.gistId}`, {
            method: 'PATCH',
            headers: this.getHeaders(),
            body: JSON.stringify(gistData)
        });

        if (!response.ok) throw new Error('Ошибка сохранения');
    }

    renderMessages() {
        const messagesDiv = document.getElementById('messages');
        const emptyState = document.getElementById('emptyState');
        
        if (this.messages.length === 0) {
            messagesDiv.innerHTML = '';
            messagesDiv.appendChild(emptyState);
            emptyState.classList.remove('hidden');
            return;
        }

        emptyState.classList.add('hidden');
        messagesDiv.innerHTML = '';

        this.messages.forEach(msg => {
            const isOwn = msg.username === this.username;
            const messageDiv = document.createElement('div');
            messageDiv.className = `message ${isOwn ? 'sent' : 'received'}`;
            
            messageDiv.innerHTML = `
                <div class="message-header">
                    <strong>${this.escapeHtml(msg.username)}</strong>
                    <span>${msg.date ? new Date(msg.date).toLocaleDateString() : ''}</span>
                </div>
                <div class="message-text">${this.escapeHtml(msg.text)}</div>
                <div class="message-time">${msg.timestamp}</div>
            `;
            
            messagesDiv.appendChild(messageDiv);
        });

        // Скролл вниз
        messagesDiv.scrollTop = messagesDiv.scrollHeight;
    }

    async clearChat() {
        if (!confirm('Очистить всю историю чата?')) return;

        this.messages = [];
        await this.saveMessages();
        this.renderMessages();
        this.showToast('Чат очищен');
    }

    startAutoUpdate() {
        if (this.autoUpdateInterval) {
            clearInterval(this.autoUpdateInterval);
        }

        if (this.isAutoUpdate) {
            this.autoUpdateInterval = setInterval(() => {
                this.loadMessages();
            }, 5000); // Обновление каждые 5 секунд
        }
    }

    toggleAutoUpdate() {
        this.isAutoUpdate = !this.isAutoUpdate;
        const statusEl = document.getElementById('autoUpdateStatus');
        statusEl.textContent = this.isAutoUpdate ? 'ВКЛ' : 'ВЫКЛ';
        
        if (this.isAutoUpdate) {
            this.startAutoUpdate();
            this.showToast('Автообновление включено');
        } else {
            clearInterval(this.autoUpdateInterval);
            this.showToast('Автообновление выключено');
        }
    }

    shareSettings() {
        const settings = {
            chatId: this.chatId
        };
        
        const shareText = `Присоединяйся к чату! ID чата: ${this.chatId}\nСайт: ${window.location.href}`;
        
        if (navigator.share) {
            navigator.share({
                title: 'GitHub Messenger',
                text: shareText
            });
        } else {
            navigator.clipboard.writeText(shareText);
            this.showToast('Настройки скопированы! Отправьте другу');
        }
    }

    showChatPanel() {
        document.getElementById('setupPanel').classList.add('hidden');
        document.getElementById('chatContainer').classList.remove('hidden');
        document.getElementById('currentChatId').textContent = this.chatId;
    }

    showSetupPanel() {
        document.getElementById('setupPanel').classList.remove('hidden');
        document.getElementById('chatContainer').classList.add('hidden');
        clearInterval(this.autoUpdateInterval);
    }

    updateStatus(text) {
        const now = new Date().toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit',
            second: '2-digit'
        });
        document.getElementById('lastUpdate').textContent = `${text} (${now})`;
    }

    showToast(message) {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.classList.add('show');
        
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }

    getHeaders() {
        return {
            'Authorization': `token ${this.githubToken}`,
            'Accept': 'application/vnd.github.v3+json',
            'Content-Type': 'application/json'
        };
    }

    async fetchGists() {
        const response = await fetch('https://api.github.com/gists', {
            headers: this.getHeaders()
        });
        
        if (!response.ok) throw new Error('Ошибка загрузки Gists');
        return await response.json();
    }

    saveSettings() {
        localStorage.setItem('github_messenger_token', this.githubToken);
        localStorage.setItem('github_messenger_username', this.username);
        localStorage.setItem('github_messenger_chatId', this.chatId);
    }

    loadSettings() {
        this.githubToken = localStorage.getItem('github_messenger_token') || '';
        this.username = localStorage.getItem('github_messenger_username') || 'Пользователь';
        this.chatId = localStorage.getItem('github_messenger_chatId') || 'github-messenger';
    }

    updateUI() {
        document.getElementById('githubToken').value = this.githubToken;
        document.getElementById('username').value = this.username;
        document.getElementById('chatId').value = this.chatId;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Инициализация при загрузке
document.addEventListener('DOMContentLoaded', () => {
    window.messenger = new GitHubMessenger();
});
