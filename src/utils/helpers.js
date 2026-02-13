import fs from 'fs/promises';
import path from 'path';

const STATE_FILE = '.state/progress.json';

export async function loadContacts(filepath) {
    const contacts = [];
    const fsExtra = await import('fs-extra');
    const csv = await import('csv-parser');

    return new Promise((resolve, reject) => {
        fsExtra.default.createReadStream(filepath)
            .pipe(csv.default({ separator: ';' }))
            .on('data', (row) => {
                if (row.telefono && row.nombre_cliente) {
                    contacts.push({
                        phone: row.telefono.trim(),
                        name: row.nombre_cliente.trim()
                    });
                }
            })
            .on('end', () => {
                resolve(contacts);
            })
            .on('error', reject);
    });
}

export function formatPhone(phone, countryCode) {
    let digits = phone.replace(/\D/g, '');
    if (!digits.startsWith(countryCode)) {
        digits = countryCode + digits;
    }
    return digits + '@c.us';
}

export async function loadState() {
    try {
        const data = await fs.readFile(STATE_FILE, 'utf-8');
        return JSON.parse(data);
    } catch (error) {
        return {
            currentIndex: 0,
            totalContacts: 0,
            lastProcessedAt: null,
            completed: false,
            lastContact: null
        };
    }
}

export async function saveState(state) {
    await fs.writeFile(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

export async function resetState() {
    const defaultState = {
        currentIndex: 0,
        totalContacts: 0,
        lastProcessedAt: null,
        completed: false,
        lastContact: null
    };
    await saveState(defaultState);
    console.log('Estado reseteado. Comenzará desde el contacto #1');
}
