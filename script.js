/**
 * PCB Electric Dashboard - Site Engine
 * Especialidad: COMPUTEC | Adrian Rivera
 */

// 1. CONFIGURACIÓN
const firebaseConfig = JSON.parse(__firebase_config);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'pbl-elite-adrian';
const apiKey = ""; // API Key dinámica para Gemini

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

let currentUser = null;

// 2. IA DE GEMINI
async function askGemini(devices) {
    const aiText = document.getElementById('ai-analysis-text');
    if (!aiText || devices.length === 0) return;

    aiText.innerHTML = `<span class="text-purple-400 animate-pulse">Analizando carga eléctrica con IA...</span>`;

    const prompt = `Actúa como ingeniero de COMPUTEC. Analiza estos equipos: ${JSON.stringify(devices)}. 
    Dame 2 consejos técnicos de ahorro de energía muy cortos (máximo 40 palabras). 
    Usa términos como "vampiros energéticos" o "eficiencia".`;

    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        });
        const data = await response.json();
        aiText.innerText = data.candidates?.[0]?.content?.parts?.[0]?.text || "Optimización recomendada.";
    } catch (e) {
        aiText.innerText = "Sugerencia: Revise los equipos de mayor wattage y considere desconectarlos cuando no estén en uso.";
    }
}

// 3. DIAGRAMAS SVG
function updateDiagram(v, r, i) {
    const container = document.getElementById('circuit-diagram');
    container.innerHTML = `
        <svg width="200" height="100" viewBox="0 0 200 100">
            <path d="M40 50 L40 20 L160 20 L160 50 M160 50 L160 80 L40 80 L40 50" fill="none" stroke="#3b82f6" stroke-width="2" class="electron" />
            <rect x="30" y="40" width="20" height="20" rx="4" fill="#030712" stroke="#3b82f6" />
            <text x="34" y="53" fill="white" font-size="8" font-weight="bold">${v}V</text>
            <path d="M150 40 L170 40 L155 45 L165 50 L155 55 L170 60" fill="none" stroke="#f43f5e" stroke-width="2" />
            <text x="175" y="55" fill="#f43f5e" font-size="8" font-weight="bold">${r}Ω</text>
            <circle cx="100" cy="20" r="10" fill="#030712" stroke="#10b981" />
            <text x="94" y="23" fill="#10b981" font-size="7" font-weight="bold">${i.toFixed(1)}A</text>
        </svg>
    `;
}

// 4. CALCULADORAS
function calcOhm() {
    const v = parseFloat(document.getElementById('ohm-v').value);
    const r = parseFloat(document.getElementById('ohm-r').value);
    if (v && r && r > 0) {
        const i = v / r;
        document.getElementById('ohm-val').innerText = i.toFixed(2) + " A";
        document.getElementById('ohm-res').classList.remove('hidden');
        updateDiagram(v, r, i);
        logEvent("Ley de Ohm", `Cálculo: ${v}V / ${r}Ω = ${i.toFixed(2)}A`);
    }
}

// 5. FIREBASE & APP LOGIC
async function init() {
    if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await auth.signInWithCustomToken(__initial_auth_token);
    } else {
        await auth.signInAnonymously();
    }

    auth.onAuthStateChanged(user => {
        if (user) {
            currentUser = user;
            syncData();
        }
    });
}

function syncData() {
    const root = db.collection('artifacts').doc(appId).collection('users').doc(currentUser.uid);
    
    root.collection('devices').onSnapshot(snap => {
        const items = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        renderTable(items);
        if (items.length > 0) askGemini(items);
    });

    root.collection('logs').onSnapshot(snap => {
        const logs = snap.docs.map(doc => doc.data());
        renderLogs(logs);
    });
}

async function logEvent(type, detail) {
    if (!currentUser) return;
    await db.collection('artifacts').doc(appId).collection('users').doc(currentUser.uid)
            .collection('logs').add({ type, detail, date: new Date().toLocaleTimeString() });
}

document.getElementById('consumptionForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
        name: document.getElementById('dev-name').value,
        watts: parseFloat(document.getElementById('dev-watts').value),
        hours: parseFloat(document.getElementById('dev-hours').value),
        timestamp: Date.now()
    };
    await db.collection('artifacts').doc(appId).collection('users').doc(currentUser.uid).collection('devices').add(data);
    e.target.reset();
});

function renderTable(items) {
    const tbody = document.getElementById('dataTable');
    tbody.innerHTML = '';
    items.forEach(item => {
        const dWh = item.watts * item.hours;
        const mkWh = (dWh * 30) / 1000;
        tbody.innerHTML += `
            <tr class="hover:bg-white/5 transition-all">
                <td class="p-6 font-bold text-white">${item.name}</td>
                <td class="p-6 text-center text-slate-400 font-mono">${item.watts}W</td>
                <td class="p-6 text-right font-bold text-blue-400">${dWh.toLocaleString()} Wh</td>
                <td class="p-6 text-right font-bold text-indigo-400">${mkWh.toFixed(2)} kWh</td>
                <td class="p-6 text-right no-print">
                    <button onclick="deleteItem('${item.id}')" class="text-slate-600 hover:text-red-500 transition-colors">✕</button>
                </td>
            </tr>`;
    });
}

function renderLogs(logs) {
    const logDiv = document.getElementById('history-log');
    logDiv.innerHTML = logs.slice(-5).reverse().map(l => `
        <div class="p-3 bg-white/5 rounded-xl border border-white/5">
            <div class="flex justify-between items-center mb-1">
                <span class="text-blue-500 font-black uppercase text-[8px]">${l.type}</span>
                <span class="text-slate-600 text-[8px]">${l.date}</span>
            </div>
            <p class="text-slate-400 italic">${l.detail}</p>
        </div>
    `).join('');
}

async function deleteItem(id) {
    await db.collection('artifacts').doc(appId).collection('users').doc(currentUser.uid).collection('devices').doc(id).delete();
}

window.onload = init;