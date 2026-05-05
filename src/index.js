import { config } from './config/index.js';
import { loadContacts, formatPhone, loadState, saveState } from './utils/helpers.js';
import { whatsappService } from './services/whatsapp.js';
import fs from 'fs/promises';
import path from 'path';

function getRandomDelay() {
    const min = config.messaging.delayMin ?? config.messaging.delayBetweenMessages ?? 90;
    const max = config.messaging.delayMax ?? min * 2;
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

let _templateIndex = 0;

async function loadMessageTemplate() {
    try {
        const templatesDir = config.files.templatesDir || './data/mensajes';
        const absPath = path.isAbsolute(templatesDir) ? templatesDir : path.resolve(process.cwd(), templatesDir);
        const files = await fs.readdir(absPath);
        const txtFiles = files.filter(file => file.endsWith('.txt')).sort();
        
        if (txtFiles.length === 0) {
            throw new Error(`No se encontraron archivos .txt en ${absPath}`);
        }
        const templateFile = txtFiles[_templateIndex % txtFiles.length];
        _templateIndex++;
        const templatePath = path.join(absPath, templateFile);
        const message = await fs.readFile(templatePath, 'utf-8');
        
        console.log(`Usando plantilla: ${templateFile}`);
        return message;
    } catch (error) {
        throw new Error(`Error cargando plantilla: ${error.message}`);
    }
}

async function sendMessageToContact(contact) {
    const chatId = formatPhone(contact.phone, config.messaging.countryCode);
    try {
        let message = await loadMessageTemplate();
        message = message.replace(/\{nombre\}/g, contact.name);

        const isRegistered = await whatsappService.isRegisteredUser(chatId);
        if (!isRegistered) {
            console.log(`Número no registrado: ${contact.phone}`);
            return false;
        }

        await whatsappService.sendMessage(chatId, message);
        console.log(`Enviado a: ${contact.name} (${contact.phone})`);
        return true;
    } catch (error) {
        console.error(`Error enviando a ${contact.name}:`, error.message);
        return false;
    }
}

async function main() {
    try {
        console.log('Iniciando Sistema de WhatsApp (Envío Continuo)...');
        const state = await loadState();
        const contacts = await loadContacts(config.files.csvPath);
        console.log(`Total contactos: ${contacts.length}`);
        if (state.completed) {
            console.log('TODOS LOS MENSAJES YA HAN SIDO ENVIADOS');
            console.log('Usa "npm run reset" para comenzar de nuevo');
            process.exit(0);
        }
        if (state.totalContacts === 0) {
            state.totalContacts = contacts.length;
        }
        console.log('Inicializando cliente...');
        await whatsappService.initialize();
        await whatsappService.waitForReady();
        let successCount = 0;
        let failCount = 0;
        const shortPauseInterval = config.messaging.shortPauseInterval ?? 10;
        const shortPauseMinutes = config.messaging.shortPauseMinutes ?? 7;
        const longPauseInterval = config.messaging.longPauseInterval ?? 45;
        const longPauseMinutes = config.messaging.longPauseMinutes ?? 61;
        const maxMessagesPerRun = config.messaging.maxMessagesPerRun ?? 45;

        console.log('Modo anti-baneo: delays aleatorios, plantillas alternadas y pausas (cada 10: 7min, cada 45: 61min)');
        console.log(`Límite por ejecución: ${maxMessagesPerRun} mensajes`);

        while (state.currentIndex < contacts.length) {
            const contact = contacts[state.currentIndex];
            console.log(`\n[${state.currentIndex + 1}/${contacts.length}] Procesando: ${contact.name}`);
            const success = await sendMessageToContact(contact);
            if (success) {
                successCount++;
                state.currentIndex++;
                state.lastProcessedAt = new Date().toISOString();
                state.lastContact = contact.name;
                await saveState(state);

                console.log(`Enviado (${successCount} exitosos, ${failCount} fallidos)`);
                console.log(`Progreso: ${state.currentIndex}/${contacts.length} mensajes procesados`);
                if (successCount >= maxMessagesPerRun) {
                    console.log(`\n⛔ LÍMITE ALCANZADO: ${successCount} mensajes enviados (máximo ${maxMessagesPerRun} por ejecución)`);
                    console.log('Deteniendo para evitar baneo. Vuelve a ejecutar más tarde para continuar.');
                    await saveState(state);
                    await whatsappService.destroy();
                    process.exit(0);
                }
                if (successCount > 0 && successCount % longPauseInterval === 0 && state.currentIndex < contacts.length) {
                    console.log(`\n⏸️  PAUSA LARGA de ${longPauseMinutes} minutos (cada ${longPauseInterval} mensajes)...`);
                    await new Promise(r => setTimeout(r, longPauseMinutes * 60 * 1000));
                } else if (successCount > 0 && successCount % shortPauseInterval === 0 && state.currentIndex < contacts.length) {
                    console.log(`\n⏸️  Pausa de ${shortPauseMinutes} minutos (cada ${shortPauseInterval} mensajes)...`);
                    await new Promise(r => setTimeout(r, shortPauseMinutes * 60 * 1000));
                } else if (state.currentIndex < contacts.length) {
                    const delay = getRandomDelay();
                    console.log(`Siguiente: ${contacts[state.currentIndex].name}`);
                    console.log(`Esperando ${delay} segundos (delay aleatorio)...`);
                    await new Promise(r => setTimeout(r, delay * 1000));
                }
            } else {
                failCount++;
                state.currentIndex++;
                state.lastProcessedAt = new Date().toISOString();
                await saveState(state);
                
                console.log(`Error en envío (${successCount} exitosos, ${failCount} fallidos)`);
                if (state.currentIndex < contacts.length) {
                    const errorDelay = 5 + Math.floor(Math.random() * 11);
                    console.log(`Esperando ${errorDelay} segundos antes del siguiente...`);
                    await new Promise(r => setTimeout(r, errorDelay * 1000));
                }
            }
        }
        state.completed = true;
        await saveState(state);
        console.log('\nPROCESO COMPLETADO');
        console.log(`Mensajes enviados exitosamente: ${successCount}`);
        console.log(`Mensajes fallidos: ${failCount}`);
        console.log(`Total procesados: ${state.currentIndex}/${contacts.length}`);
        await new Promise(r => setTimeout(r, 2000));
        await whatsappService.destroy();
        process.exit(0);

    } catch (error) {
        console.error('\nERROR CRÍTICO:', error.message);
        await whatsappService.destroy();
        process.exit(1);
    }
}

process.on('SIGINT', async () => {
    console.log('\nDeteniendo...');
    await whatsappService.destroy();
    process.exit(0);
});

main();
