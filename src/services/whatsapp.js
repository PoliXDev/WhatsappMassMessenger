import pkg from 'whatsapp-web.js';
const { Client, LocalAuth } = pkg;
import qrcode from 'qrcode-terminal';
import { config } from '../config/index.js';

class WhatsAppService {
    constructor() {
        this.client = new Client({
            authStrategy: new LocalAuth({
                dataPath: config.files.sessionDir,
                clientId: 'whatsapp-mass-messaging'
            }),
            puppeteer: {
                headless: true,
                timeout: 90000,
                ...config.puppeteer,
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-accelerated-2d-canvas',
                    '--no-first-run',
                    '--disable-gpu',
                    '--disable-software-rasterizer',
                    '--disable-extensions',
                    '--disable-accelerated-video-decode',
                    '--disable-accelerated-video-encode',
                    '--disable-features=VaapiVideoDecoder,VaapiVideoEncoder',
                    '--disable-gpu-sandbox',
                    '--ignore-gpu-blocklist',
                    '--disable-backgrounding-occluded-windows',
                    '--disable-renderer-backgrounding',
                    '--disable-background-timer-throttling',
                    '--no-zygote'
                ]
            },
            takeoverOnConflict: true,
            takeoverTimeoutMs: 0
        });

        this.isReady = false;
        this.isAuthenticated = false;

        this._initializeEvents();
    }

    _initializeEvents() {
        this.client.on('qr', (qr) => {
            console.log('\n===== ESCANEA ESTE CÓDIGO QR =====');
            qrcode.generate(qr, { small: true });
            console.log('Esperando autenticación...');
        });

        this.client.on('authenticated', () => {
            console.log('Autenticado correctamente.');
            this.isAuthenticated = true;
        });

        this.client.on('ready', () => {
            console.log('Cliente LISTO para enviar mensajes.');
            this.isReady = true;
        });

        this.client.on('auth_failure', (msg) => {
            console.error('Fallo de autenticación:', msg);
            process.exit(1);
        });

        this.client.on('disconnected', (reason) => {
            console.log('Cliente desconectado:', reason);
            this.isReady = false;
            this.isAuthenticated = false;
        });
    }

    async initialize() {
        console.log('Inicializando cliente...');
        await this.client.initialize();
    }

    async waitForReady() {
        console.log('Esperando a que el cliente esté listo...');
        while (!this.isReady) {
            await new Promise(r => setTimeout(r, 1000));
        }
    }

    async isRegisteredUser(chatId) {
        return await this.client.isRegisteredUser(chatId);
    }

    async sendMessage(chatId, message) {
        return await this.client.sendMessage(chatId, message, {
            sendSeen: false
        });
    }

    async getState() {
        return await this.client.getState();
    }

    async destroy() {
        await this.client.destroy();
    }
}

export const whatsappService = new WhatsAppService();
