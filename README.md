# WhatsApp Mass Messaging

Automated mass messaging for WhatsApp with a web control panel.

**Repository:** [github.com/PoliXDev/WhatsappMassMessenger](https://github.com/PoliXDev/WhatsappMassMessenger) Send personalized messages to contacts from a CSV file using text templates, with configurable delays, random templates, and long pauses to reduce ban risk.

## What it does

- **Web interface**: Start, pause, stop, and reset campaigns from the browser. View progress and live logs. Scan QR to link WhatsApp once.
- **CSV contacts**: Load contacts from CSV (e.g. `telefono`; `nombre_cliente`). Resume from last position using saved state.
- **Message templates**: Use `.txt` files in a folder; placeholders like `{nombre}` are replaced per contact. One random template is picked per message.
- **Anti-ban behavior**: Random delay between messages, optional long pause every N messages, and configurable min/max delay.

## Libraries

| Package | Purpose |
|--------|--------|
| **whatsapp-web.js** | WhatsApp Web automation (auth, send, check registered) |
| **express** | HTTP server and REST API |
| **socket.io** | Real-time UI updates (logs, progress, QR) |
| **qrcode** | Generate QR image for web UI |
| **qrcode-terminal** | Show QR in terminal (CLI mode) |
| **csv-parser** | Parse contact CSV files |
| **fs-extra** | File system and config loading |
| **cors** | CORS for API |
| **dotenv** | Environment variables (optional) |

## Installation

```bash
git clone https://github.com/PoliXDev/WhatsappMassMessenger.git
cd WhatsappMassMessenger
npm install
```

Create `data/contactos.csv` (columns: `telefono`; `nombre_cliente`) and add `.txt` message templates in `data/mensajes/`. Edit `config/config.json` for delays and paths. Then run:

```bash
npm run web
```

Open http://localhost:3000, choose message and contacts file, set delay, and click **Iniciar Envío**. Scan the QR with WhatsApp when prompted.

## Scripts

- `npm run web` — Start web server and control panel (http://localhost:3000).
- `npm start` — CLI mode (no web UI).
- `npm run reset` — Reset progress and start from the first contact again.

## Developer

**Daniel Ruiz**
