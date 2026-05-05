import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, '../../config/config.json');

const DEFAULT_CONFIG = {
    messaging: {
        delayBetweenMessages: 90,
        delayMin: 90,
        delayMax: 180,
        shortPauseInterval: 10,
        shortPauseMinutes: 7,
        longPauseInterval: 45,
        longPauseMinutes: 61,
        maxMessagesPerRun: 45,
        maxRetries: 3,
        testMode: false,
        countryCode: '58'
    },
    files: {
        csvPath: './data/contactos.csv',
        templatesDir: './data/mensajes',
        sessionDir: './.wwebjs_auth'
    },
    logging: {
        level: 'info',
        file: './logs/whatsapp-messaging.log'
    },
    puppeteer: {
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu'
        ],
        headless: true,
        timeout: 60000
    },
    takeoverOnConflict: true,
    takeoverTimeoutMs: 0
};

async function loadConfig() {
    try {
        if (await fs.pathExists(CONFIG_PATH)) {
            const fileConfig = await fs.readJson(CONFIG_PATH);
            return {
                ...DEFAULT_CONFIG,
                ...fileConfig,
                messaging: { ...DEFAULT_CONFIG.messaging, ...fileConfig.messaging },
                files: { ...DEFAULT_CONFIG.files, ...fileConfig.files },
                logging: { ...DEFAULT_CONFIG.logging, ...fileConfig.logging },
                puppeteer: { ...DEFAULT_CONFIG.puppeteer, ...fileConfig.puppeteer }
            };
        }
    } catch (error) {
        console.warn('Could not load config file, using defaults:', error.message);
    }
    return DEFAULT_CONFIG;
}

export const config = await loadConfig();
