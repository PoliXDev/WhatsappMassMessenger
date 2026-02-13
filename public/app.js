const socket = io();
const statusBadge = document.getElementById('statusBadge');
const statusText = statusBadge.querySelector('.status-text');
const messageFile = document.getElementById('messageFile');
const contactsFile = document.getElementById('contactsFile');
const delayInput = document.getElementById('delay');
const startBtn = document.getElementById('startBtn');
const pauseBtn = document.getElementById('pauseBtn');
const stopBtn = document.getElementById('stopBtn');
const resetBtn = document.getElementById('resetBtn');
const clearLogBtn = document.getElementById('clearLogBtn');
const sentCount = document.getElementById('sentCount');
const totalCount = document.getElementById('totalCount');
const successCount = document.getElementById('successCount');
const failedCount = document.getElementById('failedCount');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const lastContact = document.getElementById('lastContact');
const logContainer = document.getElementById('logContainer');
const qrModal = document.getElementById('qrModal');
const qrImage = document.getElementById('qrImage');

let isPaused = false;

async function loadConfig() {
    try {
        const [status, messages, contacts] = await Promise.all([
            fetch('/api/status').then(r => r.json()),
            fetch('/api/messages').then(r => r.json()),
            fetch('/api/contacts-files').then(r => r.json())
        ]);
        messageFile.innerHTML = messages.messages.map(file => 
            `<option value="${file}">${file}</option>`
        ).join('');
        contactsFile.innerHTML = contacts.contacts.map(file => 
            `<option value="${file}">${file}</option>`
        ).join('');
        if (status.config) {
            delayInput.value = status.config.delay || 90;
        }
        if (status.state) {
            updateProgress({
                current: status.state.currentIndex,
                total: status.state.totalContacts,
                percent: Math.round((status.state.currentIndex / status.state.totalContacts) * 100)
            });

            if (status.state.lastContact) {
                lastContact.querySelector('span').textContent = status.state.lastContact;
            }
        }
        if (status.isRunning) {
            setRunningState();
        }

    } catch (error) {
        addLog('error', `Error cargando configuración: ${error.message}`);
    }
}

startBtn.addEventListener('click', async () => {
    const selectedMessage = messageFile.value;
    const selectedContacts = contactsFile.value;
    const delay = delayInput.value;

    if (!selectedMessage || !selectedContacts) {
        alert('Por favor selecciona un archivo de mensaje y contactos');
        return;
    }

    try {
        const response = await fetch('/api/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                messageFile: selectedMessage,
                contactsFile: selectedContacts,
                delay: parseInt(delay)
            })
        });

        const data = await response.json();

        if (response.ok) {
            setRunningState();
            addLog('success', data.message);
        } else {
            addLog('error', data.error);
        }
    } catch (error) {
        addLog('error', `Error iniciando: ${error.message}`);
    }
});

pauseBtn.addEventListener('click', async () => {
    try {
        const response = await fetch('/api/pause', {
            method: 'POST'
        });

        const data = await response.json();

        if (response.ok) {
            isPaused = data.isPaused;
            if (isPaused) {
                setPausedState();
                addLog('warning', 'Proceso pausado');
            } else {
                setRunningState();
                addLog('info', 'Proceso reanudado');
            }
        }
    } catch (error) {
        addLog('error', `Error: ${error.message}`);
    }
});

stopBtn.addEventListener('click', async () => {
    if (!confirm('¿Estás seguro de detener el proceso?')) {
        return;
    }

    try {
        const response = await fetch('/api/stop', {
            method: 'POST'
        });

        const data = await response.json();

        if (response.ok) {
            setStoppedState();
            addLog('warning', data.message);
        }
    } catch (error) {
        addLog('error', `Error: ${error.message}`);
    }
});

resetBtn.addEventListener('click', async () => {
    if (!confirm('¿Estás seguro de resetear el progreso? Esto reiniciará desde el contacto #1')) {
        return;
    }

    try {
        const response = await fetch('/api/reset', {
            method: 'POST'
        });

        const data = await response.json();

        if (response.ok) {
            addLog('success', data.message);
            updateProgress({ current: 0, total: 0, percent: 0, success: 0, failed: 0 });
            lastContact.querySelector('span').textContent = '-';
        }
    } catch (error) {
        addLog('error', `Error: ${error.message}`);
    }
});

clearLogBtn.addEventListener('click', () => {
    logContainer.innerHTML = '';
    addLog('info', 'Log limpiado');
});

socket.on('log', (data) => {
    addLog(data.type, data.message);
});

socket.on('progress', (data) => {
    updateProgress(data);
    if (data.lastContact) {
        lastContact.querySelector('span').textContent = data.lastContact;
    }
});

socket.on('status', (data) => {
    if (data.isPaused) {
        setPausedState();
    } else {
        setRunningState();
    }
});

socket.on('qr', (data) => {
    if (data.show && data.image) {
        showQRModal(data.image);
    } else {
        hideQRModal();
    }
});

function addLog(type, message) {
    const time = new Date().toLocaleTimeString();
    const entry = document.createElement('div');
    entry.className = `log-entry log-${type}`;
    entry.innerHTML = `
        <span class="log-time">${time}</span>
        <span class="log-message">${message}</span>
    `;
    logContainer.appendChild(entry);
    logContainer.scrollTop = logContainer.scrollHeight;
}

function updateProgress(data) {
    sentCount.textContent = data.current || 0;
    totalCount.textContent = data.total || 0;
    successCount.textContent = data.success || 0;
    failedCount.textContent = data.failed || 0;
    
    const percent = data.percent || 0;
    progressFill.style.width = `${percent}%`;
    progressText.textContent = `${percent}%`;
}

function setRunningState() {
    statusBadge.classList.remove('paused');
    statusBadge.classList.add('running');
    statusText.textContent = 'En Ejecución';
    startBtn.disabled = true;
    pauseBtn.disabled = false;
    stopBtn.disabled = false;
    pauseBtn.textContent = 'Pausar';
}

function setPausedState() {
    statusBadge.classList.remove('running');
    statusBadge.classList.add('paused');
    statusText.textContent = 'Pausado';
    pauseBtn.textContent = 'Reanudar';
}

function setStoppedState() {
    statusBadge.classList.remove('running', 'paused');
    statusText.textContent = 'Detenido';
    startBtn.disabled = false;
    pauseBtn.disabled = true;
    stopBtn.disabled = true;
}

function showQRModal(imageData) {
    qrImage.src = imageData;
    qrModal.classList.add('show');
    addLog('info', 'Código QR generado. Por favor escanéalo con WhatsApp.');
}

function hideQRModal() {
    qrModal.classList.remove('show');
    qrImage.src = '';
}

loadConfig();

