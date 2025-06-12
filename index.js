// This file is part of the Discord.js guide: https://discordjs.guide
// and is licensed under the MIT License: https://opensource.org/license/mit/
// This code is a basic setup for a Discord bot using discord.js.
// It includes command handling, event handling, and error handling.
// Make sure to install the required packages with `npm install discord.js node:fs node:path`
// and replace the `token` in `config.json` with your bot's token.

const fs = require('node:fs/promises');
const fssync = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits } = require('discord.js');
const { token } = require('./config.json');

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.MessageContent] });
client.commands = new Collection();

const moduleCache = new Map();
const CACHE_FILE = path.resolve(__dirname, '.filecache.json');

// --- Debounced persistent file list cache ---
let cacheWriteTimeout = null;
let cacheWritePending = false;
async function writeCacheDebounced(cache) {
    cacheWritePending = true;
    if (cacheWriteTimeout) clearTimeout(cacheWriteTimeout);
    cacheWriteTimeout = setTimeout(async () => {
        try {
            await fs.writeFile(CACHE_FILE, JSON.stringify(cache, null, 2));
            cacheWritePending = false;
        } catch (err) {
            console.error('[ERROR] Failed to write cache file:', err);
        }
    }, 300); // 300ms debounce
}

async function getFileList(type, scanFn) {
    let cache = {};
    if (fssync.existsSync(CACHE_FILE)) {
        try {
            cache = JSON.parse(await fs.readFile(CACHE_FILE, 'utf8'));
        } catch { cache = {}; }
    }
    if (cache[type] && Array.isArray(cache[type])) {
        return cache[type];
    }
    // Scan disk and update cache
    const files = await scanFn();
    cache[type] = files;
    await writeCacheDebounced(cache);
    return files;
}

// --- Hot reload support ---
function hotReload(filePath) {
    moduleCache.delete(filePath);
    delete require.cache[require.resolve(filePath)];
    console.log(`[HOT RELOAD] Reloaded module: ${filePath}`);
}

function cachedRequire(filePath) {
    if (moduleCache.has(filePath)) {
        return moduleCache.get(filePath);
    }
    const mod = require(filePath);
    moduleCache.set(filePath, mod);
    return mod;
}

// --- Command loader with persistent cache and duplicate check ---
async function loadCommands({ forceRescan = false } = {}) {
    const foldersPath = path.resolve(__dirname, 'commands');
    let commandFilePaths = [];

    // Scan subfolders for .js files (like deploy-commands.js)
    const commandFolders = await fs.readdir(foldersPath, { withFileTypes: true });
    for (const folder of commandFolders) {
        if (folder.isDirectory()) {
            const commandsPath = path.resolve(foldersPath, folder.name);
            const files = await fs.readdir(commandsPath, { withFileTypes: true });
            for (const file of files) {
                if (file.isFile() && file.name.endsWith('.js')) {
                    commandFilePaths.push(path.resolve(commandsPath, file.name));
                }
            }
        }
    }

    let total = 0;
    const seenNames = new Set();
    await Promise.all(commandFilePaths.map(async (filePath) => {
        try {
            hotReload(filePath);
            const command = cachedRequire(filePath);
            if ('data' in command && 'execute' in command) {
                if (seenNames.has(command.data.name)) {
                    console.warn(`[DUPLICATE] Command name "${command.data.name}" defined in multiple files.`);
                }
                seenNames.add(command.data.name);
                client.commands.set(command.data.name, command);
                total++;
            } else {
                console.warn(`[WARNING] The command at ${filePath} is missing a required "data" or "execute" property.`);
            }
        } catch (error) {
            console.error(`[ERROR] Failed to load command at ${filePath}:`, error);
        }
    }));

    console.log(`[INFO] Loaded ${total} commands.`);
    return total;
}

// --- Event loader with persistent cache ---
async function loadEvents({ forceRescan = false } = {}) {
    const eventsPath = path.resolve(__dirname, 'events');
    const scanFn = async () => {
        try {
            return (await fs.readdir(eventsPath, { withFileTypes: true }))
                .filter(f => f.isFile() && f.name.endsWith('.js'))
                .map(f => path.resolve(eventsPath, f.name));
        } catch {
            console.error(`[ERROR] Events folder not found at ${eventsPath}`);
            return [];
        }
    };
    const eventFilePaths = forceRescan
        ? await scanFn()
        : await getFileList('events', scanFn);

    let total = 0;
    await Promise.all(eventFilePaths.map(async (filePath) => {
        try {
            hotReload(filePath); // Always reload for hot-reload support
            const event = cachedRequire(filePath);
            if (event && typeof event.name === 'string' && typeof event.execute === 'function') {
                if (event.once) {
                    client.once(event.name, (...args) => event.execute(...args));
                } else {
                    client.on(event.name, (...args) => event.execute(...args));
                }
                total++;
            } else {
                console.warn(`[WARNING] The event at ${filePath} is missing a required "name" or "execute" property.`);
            }
        } catch (error) {
            console.error(`[ERROR] Failed to load event at ${filePath}:`, error);
        }
    }));
    console.log(`[INFO] Loaded ${total} events.`);
    return total;
}

// --- Hot reload command (owner only) ---
client.on('messageCreate', async (msg) => {
    console.log(`[DEBUG] Received message: ${msg.content} from ${msg.author.id}`);
    if (msg.content === '!reload' && msg.author.id === '1035075837260738580') { // Replace with your user ID
        console.log('[HOT RELOAD] Manual reload triggered by owner.');
        await loadCommands({ forceRescan: true });
        await loadEvents({ forceRescan: true });
        msg.reply('Reloaded commands and events!');
    }
});

// Global error handling for stability
process.on('unhandledRejection', (reason, p) => {
    console.error('[UNHANDLED REJECTION]', reason, p);
});
process.on('uncaughtException', (err) => {
    console.error('[UNCAUGHT EXCEPTION]', err);
});

(async () => {
    try {
        console.time('Startup');
        const [cmdCount, evtCount] = await Promise.all([loadCommands(), loadEvents()]);
        if (cmdCount === 0) {
            console.error('[FATAL] No commands loaded. Exiting.');
            process.exit(1);
        }
        if (evtCount === 0) {
            console.error('[FATAL] No events loaded. Exiting.');
            process.exit(1);
        }
        console.timeEnd('Startup');
        await client.login(token);
    } catch (err) {
        console.error('[FATAL] Startup error:', err);
        process.exit(1);
    }
})();
console.log('EVENTS DIR:', fssync.readdirSync(path.resolve(__dirname, 'events')));