import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';
import QRCode from 'qrcode';
import { config } from './config/index.js';
import { loadContacts, loadState, saveState, resetState } from './utils/helpers.js';
import { whatsappService } from './services/whatsapp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

let isRunning = false;
let isPaused = false;
let currentProcess = null;

app.get('/api/status', async (req, res) => {
    try {
        const state = await loadState();
        const files = await fs.readdir('./data/mensajes');
        const messageFiles = files.filter(f => f.endsWith('.txt'));
        
        res.json({
            isRunning,
            isPaused,
            state,
            availableMessages: messageFiles,
            config: {
                delay: config.messaging.delayBetweenMessages,
                delayMin: config.messaging.delayMin,
                delayMax: config.messaging.delayMax,
                longPauseInterval: config.messaging.longPauseInterval,
                longPauseMinutes: config.messaging.longPauseMinutes,
                countryCode: config.messaging.countryCode
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/messages', async (req, res) => {
    try {
        const files = await fs.readdir('./data/mensajes');
        const messageFiles = files.filter(f => f.endsWith('.txt'));
        res.json({ messages: messageFiles });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/contacts-files', async (req, res) => {
    try {
        const files = await fs.readdir('./data');
        const csvFiles = files.filter(f => f.endsWith('.csv'));
        res.json({ contacts: csvFiles });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/start', async (req, res) => {
    if (isRunning) {
        return res.status(400).json({ error: 'El sistema ya está ejecutándose' });
    }

    const { messageFile, contactsFile, delay } = req.body;
    
    try {
        isRunning = true;
        isPaused = false;

        if (delay) {
            const d = parseInt(delay);
            config.messaging.delayBetweenMessages = d;
            config.messaging.delayMin = d;
            config.messaging.delayMax = Math.max(d + 60, d * 2);
        }

        config.files.csvPath = `./data/${contactsFile}`;
        res.json({ success: true, message: 'Proceso iniciado' });
        startMessaging(messageFile);
    } catch (error) {
        isRunning = false;
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/pause', (req, res) => {
    isPaused = !isPaused;
    io.emit('status', { isPaused });
    res.json({ success: true, isPaused });
});

app.post('/api/stop', async (req, res) => {
    isRunning = false;
    isPaused = false;
    
    try {
        await whatsappService.destroy();
    } catch (error) {
        console.error('Error al detener:', error);
    }
    
    res.json({ success: true, message: 'Proceso detenido' });
});

app.post('/api/reset', async (req, res) => {
    try {
        await resetState();
        res.json({ success: true, message: 'Progreso reseteado' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

function getRandomDelay() {
    const min = config.messaging.delayMin ?? config.messaging.delayBetweenMessages ?? 90;
    const max = config.messaging.delayMax ?? min * 2;
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function loadRandomTemplate(templatesDir) {
    const files = await fs.readdir(templatesDir);
    const txtFiles = files.filter(f => f.endsWith('.txt'));
    if (txtFiles.length === 0) {
        throw new Error(`No se encontraron archivos .txt en ${templatesDir}`);
    }
    const randomFile = txtFiles[Math.floor(Math.random() * txtFiles.length)];
    const content = await fs.readFile(path.join(templatesDir, randomFile), 'utf-8');
    return { content, fileName: randomFile };
}

async function startMessaging(messageFile) {
    try {
        io.emit('log', { type: 'info', message: 'Iniciando Sistema de WhatsApp...' });
        io.emit('log', { type: 'info', message: 'Modo anti-baneo: delays aleatorios, plantillas alternadas y pausas largas' });
        
        const state = await loadState();
        const contacts = await loadContacts(config.files.csvPath);
        
        io.emit('log', { type: 'info', message: `Total contactos: ${contacts.length}` });
        
        if (state.completed) {
            io.emit('log', { type: 'warning', message: 'Todos los mensajes ya han sido enviados' });
            isRunning = false;
            return;
        }

        if (state.totalContacts === 0) {
            state.totalContacts = contacts.length;
        }

        setupQRListener();
        io.emit('log', { type: 'info', message: 'Inicializando cliente de WhatsApp...' });
        await whatsappService.initialize();
        await whatsappService.waitForReady();
        io.emit('qr', { show: false });
        io.emit('log', { type: 'success', message: 'Cliente listo para enviar mensajes' });

        let successCount = 0;
        let failCount = 0;
        const templatesDir = config.files.templatesDir || './data/mensajes';
        const longPauseInterval = config.messaging.longPauseInterval ?? 10;
        const longPauseMinutes = config.messaging.longPauseMinutes ?? 10;

        while (state.currentIndex < contacts.length && isRunning) {
            while (isPaused && isRunning) {
                await new Promise(r => setTimeout(r, 1000));
            }

            if (!isRunning) break;

            const contact = contacts[state.currentIndex];
            const { content: messageTemplate, fileName: templateName } = await loadRandomTemplate(templatesDir);
            
            io.emit('log', { 
                type: 'info', 
                message: `[${state.currentIndex + 1}/${contacts.length}] Procesando: ${contact.name} (plantilla: ${templateName})` 
            });
            const success = await sendMessage(contact, messageTemplate);

            if (success) {
                successCount++;
                state.currentIndex++;
                state.lastProcessedAt = new Date().toISOString();
                state.lastContact = contact.name;
                await saveState(state);

                io.emit('progress', {
                    current: state.currentIndex,
                    total: contacts.length,
                    percent: Math.round((state.currentIndex / contacts.length) * 100),
                    success: successCount,
                    failed: failCount,
                    lastContact: contact.name
                });

                io.emit('log', { 
                    type: 'success', 
                    message: `Enviado a: ${contact.name} (${contact.phone})` 
                });
                if (successCount > 0 && successCount % longPauseInterval === 0 && state.currentIndex < contacts.length) {
                    const pauseSeconds = longPauseMinutes * 60;
                    io.emit('log', { 
                        type: 'warning', 
                        message: `Pausa larga de ${longPauseMinutes} minutos (cada ${longPauseInterval} mensajes)...` 
                    });
                    await new Promise(r => setTimeout(r, pauseSeconds * 1000));
                } else if (state.currentIndex < contacts.length) {
                    const delay = getRandomDelay();
                    io.emit('log', { 
                        type: 'info', 
                        message: `Esperando ${delay} segundos (delay aleatorio)...` 
                    });
                    await new Promise(r => setTimeout(r, delay * 1000));
                }
            } else {
                failCount++;
                state.currentIndex++;
                await saveState(state);

                io.emit('progress', {
                    current: state.currentIndex,
                    total: contacts.length,
                    percent: Math.round((state.currentIndex / contacts.length) * 100),
                    success: successCount,
                    failed: failCount
                });
                if (state.currentIndex < contacts.length) {
                    const errorDelay = 5 + Math.floor(Math.random() * 11);
                    io.emit('log', { type: 'info', message: `Esperando ${errorDelay} segundos antes del siguiente...` });
                    await new Promise(r => setTimeout(r, errorDelay * 1000));
                }
            }
        }
        if (state.currentIndex >= contacts.length) {
            state.completed = true;
            await saveState(state);
        }

        io.emit('log', { 
            type: 'success', 
            message: `Proceso completado: ${successCount} exitosos, ${failCount} fallidos` 
        });

        await whatsappService.destroy();
        isRunning = false;

    } catch (error) {
        io.emit('log', { type: 'error', message: `Error: ${error.message}` });
        isRunning = false;
    }
}

async function sendMessage(contact, messageTemplate) {
    try {
        const chatId = formatPhone(contact.phone, config.messaging.countryCode);
        let message = messageTemplate.replace(/\{nombre\}/g, contact.name);

        const isRegistered = await whatsappService.isRegisteredUser(chatId);
        if (!isRegistered) {
            io.emit('log', { 
                type: 'warning', 
                message: `Número no registrado: ${contact.phone}` 
            });
            return false;
        }

        await whatsappService.sendMessage(chatId, message);
        return true;
    } catch (error) {
        io.emit('log', { 
            type: 'error', 
            message: `Error enviando a ${contact.name}: ${error.message}` 
        });
        return false;
    }
}

function formatPhone(phone, countryCode) {
    let digits = phone.replace(/\D/g, '');
    if (!digits.startsWith(countryCode)) {
        digits = countryCode + digits;
    }
    return digits + '@c.us';
}

function setupQRListener() {
    whatsappService.client.removeAllListeners('qr');
    whatsappService.client.on('qr', async (qr) => {
        try {
            io.emit('log', { type: 'info', message: 'Código QR generado. Escanéalo con WhatsApp...' });
            const qrImage = await QRCode.toDataURL(qr, {
                width: 400,
                margin: 2,
                color: {
                    dark: '#000000',
                    light: '#FFFFFF'
                }
            });
            io.emit('qr', {
                show: true,
                image: qrImage
            });
        } catch (error) {
            io.emit('log', { type: 'error', message: `Error generando QR: ${error.message}` });
        }
    });
}

io.on('connection', (socket) => {
    socket.on('disconnect', () => {});
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
    console.log(`Servidor: http://localhost:${PORT}`);
});

