// --- 1. CONFIG & STATE ---
const SUPABASE_URL = 'https://trvbxwzpbrqtbsrcneqj.supabase.co'; 
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRydmJ4d3pwYnJxdGJzcmNuZXFqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2ODc1NjUsImV4cCI6MjA5MTI2MzU2NX0.j_YAQELBQYIyFi-MQ27Mv_wHkmmNFqunWvjHw2TZNVk'; 
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY); 

const TOTAL_CHALLENGES = 187; 
const colors = ['#FF3B30','#FF9500', '#FFCC00','#4CD964','#5AC8FA','#007AFF', '#5856D6']; 

const badgeLevels = [
    { limit: 187, color: '#5856D6', num: 7 },
    { limit: 150, color: '#007AFF', num: 6 },
    { limit: 100, color: '#5AC8FA', num: 5 },
    { limit: 50, color: '#4CD964', num: 4 },
    { limit: 20, color: '#FFCC00', num: 3 },
    { limit: 5, color: '#FF9500', num: 2 },
    { limit: 1, color: '#FF3B30', num: 1 }
];

let selectedColor = colors[0]; 
let completedPuzzles = []; 
let puzzleDatabase = {}; 
const cube = Array(3).fill(null).map(() => Array(3).fill(null).map(() => Array(3).fill(null))); 

const basePieces = [
    [[0,0,0], [1,0,0], [0,1,0]],
    [[0,0,0], [1,0,0], [2,0,0], [0,1,0]],
    [[0,0,0], [1,0,0], [2,0,0], [1,1,0]],
    [[0,1,0], [1,1,0], [1,0,0], [2,0,0]],
    [[0,0,0], [1,0,0], [0,1,0], [1,0,1]],
    [[0,0,0], [1,0,0], [0,1,0], [0,1,1]],
    [[0,0,0], [1,0,0], [0,1,0], [0,0,1]]
];

const pieceOptions = [
    { label: '1', index: 1 }, { label: '2', index: 3 }, { label: '3', index: 2 },
    { label: '4', index: 4 }, { label: '5', index: 5 }, { label: '6', index: 6 }
]; 

// --- 2. MATH & LOGIC ---
const rotateX = p => [p[0], p[2], -p[1]]; 
const rotateY = p => [-p[2], p[1], p[0]]; 
const rotateZ = p => [p[1], -p[0], p[2]]; 

function normalize(shape) {
    let minX = Math.min(...shape.map(p => p[0])); 
    let minY = Math.min(...shape.map(p => p[1])); 
    let minZ = Math.min(...shape.map(p => p[2])); 
    let norm = shape.map(p => [p[0]-minX, p[1]-minY, p[2]-minZ]); 
    norm.sort((a,b) => a[0]-b[0] || a[1]-b[1] || a[2]-b[2]); 
    return norm.map(p => p.join(',')).join(';'); 
}

function get24Rotations(shape) {
    const result = new Set(); 
    for(let i = 0; i < 6; i++) {
        let current = shape; 
        if (i===1) current = current.map(rotateX); 
        else if (i===2) current = current.map(rotateX).map(rotateX); 
        else if (i===3) current = current.map(rotateX).map(rotateX).map(rotateX); 
        else if (i===4) current = current.map(rotateY); 
        else if (i===5) current = current.map(rotateY).map(rotateY).map(rotateY); 
        for(let j = 0; j < 4; j++) {
            current = current.map(rotateZ); 
            result.add(normalize(current)); 
        }
    }
    return result; 
}
const validPieceSets = basePieces.map(p => get24Rotations(p)); 

// --- 3. UI WORKFLOW & OFFLINE STORAGE ---
function loadLocalProgress() {
    const local = localStorage.getItem('qbuzzle_completed');
    if (local) {
        completedPuzzles = JSON.parse(local);
        updateProgressUI();
    }
}

function saveToPendingSync(puzzleId) {
    let pending = JSON.parse(localStorage.getItem('qbuzzle_pending') || "[]");
    if (!pending.includes(puzzleId)) {
        pending.push(puzzleId);
        localStorage.setItem('qbuzzle_pending', JSON.stringify(pending));
    }
}

async function syncOfflineProgress() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const pending = JSON.parse(localStorage.getItem('qbuzzle_pending') || "[]");
    
    if (session && pending.length > 0) {
        const updates = pending.map(id => ({ puzzle_id: id, user_id: session.user.id }));
        const { error } = await supabaseClient.from('user_progress').insert(updates);
        if (!error) {
            localStorage.setItem('qbuzzle_pending', "[]"); // Clear pending after success
        }
    }
}

function revealGrids() {
    document.getElementById('solve-area').classList.remove('hidden'); 
    document.getElementById('solved-it-btn').classList.add('hidden'); 
    for(let i=0; i<6; i++) document.getElementById(`piece-select-${i}`).disabled = true; 
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); 
}

function resetSolveArea() {
    document.getElementById('solve-area').classList.add('hidden'); 
    document.getElementById('solved-it-btn').classList.remove('hidden'); 
    document.getElementById('result').style.display = 'none'; 
    for(let i=0; i<6; i++) document.getElementById(`piece-select-${i}`).disabled = false; 
    clearGrid(); 
}

function generatePuzzleId() {
    let pieces = []; 
    for (let i = 0; i < 6; i++) {
        const select = document.getElementById(`piece-select-${i}`); 
        if (select) pieces.push(select.options[select.selectedIndex].text); 
    }
    pieces.push('7'); 
    const normalId = [...pieces].sort().join(''); 
    const mirroredPieces = pieces.map(p => p === '4' ? '5' : (p === '5' ? '4' : p)); 
    const mirroredId = mirroredPieces.sort().join(''); 
    return normalId < mirroredId ? normalId : mirroredId; 
}

function updateStatusUI() {
    const currentId = generatePuzzleId(); 
    const isSolved = completedPuzzles.includes(currentId); 
    const difficulty = puzzleDatabase[currentId] || '---'; 
    
    document.getElementById('difficulty-badge').innerText = difficulty; 
    document.getElementById('solved-badge').innerText = isSolved ? "✓ Solved" : "Unsolved"; 
    document.getElementById('solved-badge').style.color = isSolved ? "var(--success)" : "#999"; 
    
    const statusDiv = document.getElementById('completion-status'); 
    const btn = document.getElementById('check-btn'); 

    if (isSolved) {
        statusDiv.style.display = 'block'; 
        btn.innerText = "Already Completed"; 
        btn.style.background = "#6c757d"; 
    } else {
        statusDiv.style.display = 'none'; 
        btn.innerText = "Confirm Solution"; 
        btn.style.background = "var(--primary)"; 
    }
}

// --- 4. DATA & PROGRESS ---
async function fetchAllPuzzleData() {
    const { data, error } = await supabaseClient.from('challenges').select('puzzle_id, difficulty_level'); 
    if (!error && data) {
        data.forEach(row => { puzzleDatabase[String(row.puzzle_id)] = row.difficulty_level; });
        updateStatusUI(); 
        populateAllPuzzlesList();
    }
}

async function selectRandomUnsolvedPuzzle() {
    const availableIds = Object.keys(puzzleDatabase).filter(id => {
        return !completedPuzzles.includes(id) && puzzleDatabase[id] !== 'Impossible'; 
    });

    if (availableIds.length === 0) {
        alert("All puzzles solved!"); 
        return;
    }
    applyPuzzleIdToUI(availableIds[Math.floor(Math.random() * availableIds.length)]); 
    resetSolveArea(); 
}

function applyPuzzleIdToUI(id) {
    const pieceTypes = id.substring(0, 6).split(''); 
    pieceTypes.forEach((type, i) => {
        const select = document.getElementById(`piece-select-${i}`); 
        if (select) {
            for (let opt of select.options) {
                if (opt.text === type) { select.value = opt.value; break; } 
            }
        }
    });
    updateStatusUI(); 
}

function togglePuzzleList(e) {
    e.preventDefault();
    const section = document.getElementById('all-puzzles-section');
    section.classList.toggle('hidden');
    document.getElementById('see-all-link').innerText = section.classList.contains('hidden') ? 'See all puzzles' : 'Hide puzzles';
}

function populateAllPuzzlesList() {
    const list = document.getElementById('puzzles-list');
    list.innerHTML = '';
    const sortedIds = Object.keys(puzzleDatabase).sort();
    
    sortedIds.forEach(id => {
        const li = document.createElement('li');
        const isSolved = completedPuzzles.includes(id);
        li.innerText = `${id} - ${puzzleDatabase[id]}`;
        if (isSolved) {
            li.classList.add('solved');
            li.innerText += ' ✓';
        }
        li.onclick = () => {
            applyPuzzleIdToUI(id);
            resetSolveArea();
            document.getElementById('all-puzzles-section').classList.add('hidden');
        };
        list.appendChild(li);
    });
}

// --- 5. INITIALIZATION ---
async function initApp() {
    loadLocalProgress(); // Load local data immediately for instant UI
    setupDividers();
    
    // Setup Palette
    const palette = document.getElementById('palette'); 
    colors.forEach((color, i) => {
        const wrapper = document.createElement('div'); 
        wrapper.className = 'palette-item'; 
        wrapper.style.backgroundColor = color; 
        if (color === selectedColor) wrapper.classList.add('selected'); 

        wrapper.onclick = () => {
            document.querySelectorAll('.palette-item').forEach(p => p.classList.remove('selected')); 
            wrapper.classList.add('selected'); 
            selectedColor = color; 
        };

        if (i < 6) {
            const select = document.createElement('select'); 
            select.id = `piece-select-${i}`; 
            select.onchange = updateStatusUI; 
            pieceOptions.forEach((opt, optIdx) => {
                const option = document.createElement('option'); 
                option.value = opt.index; 
                option.textContent = opt.label; 
                if (optIdx === i) option.selected = true; 
                select.appendChild(option); 
            });
            wrapper.appendChild(select); 
        } else {
            const fixed = document.createElement('div'); 
            fixed.className = 'fixed-piece'; 
            fixed.textContent = '7'; 
            wrapper.appendChild(fixed); 
        }
        palette.appendChild(wrapper); 
    });

    // Setup Grids
    const gridsContainer = document.getElementById('grids'); 
    for (let z = 0; z < 3; z++) {
        const layer = document.createElement('div'); 
        layer.className = 'layer'; 
        layer.innerHTML = `<h3 style="margin:0 0 5px 0; font-size:0.8rem; text-align:center;">Layer ${z + 1}</h3>`; 
        const grid = document.createElement('div'); 
        grid.className = 'grid'; 
        for (let y = 0; y < 3; y++) {
            for (let x = 0; x < 3; x++) {
                const cell = document.createElement('div'); 
                cell.className = 'cell'; 
                cell.onclick = () => {
                    if (cube[z][y][x] === selectedColor) {
                        cube[z][y][x] = null; 
                        cell.style.backgroundColor = '#fff'; 
                    } else {
                        cube[z][y][x] = selectedColor; 
                        cell.style.backgroundColor = selectedColor; 
                    }
                };
                grid.appendChild(cell); 
            }
        }
        layer.appendChild(grid); 
        gridsContainer.appendChild(layer); 
    }

    document.getElementById('check-btn').onclick = validateCube; 
    
    // Auth & Network Sync
    await ensureAuthenticated(); 
    window.addEventListener('online', syncOfflineProgress);
    
    // Hide Splash Screen
    const splash = document.getElementById('splash-screen');
    splash.style.opacity = '0';
    setTimeout(() => splash.style.display = 'none', 500);
}

function setupDividers() {
    const track = document.getElementById('progress-track');
    badgeLevels.forEach(level => {
        if (level.limit <= TOTAL_CHALLENGES) {
            const divider = document.createElement('div');
            divider.className = 'level-divider';
            let position = (level.limit / TOTAL_CHALLENGES) * 100;
            if (position === 100) position = 99.3; 
            divider.style.left = `${position}%`;
            divider.style.backgroundColor = level.color;
            track.appendChild(divider);
        }
    });
}

// --- 6. AUTH & PROGRESS SYNC ---
async function handleSignIn() {
    const email = document.getElementById('email').value; 
    const password = document.getElementById('password').value; 
    const { error } = await supabaseClient.auth.signInWithPassword({ email, password }); 
    if (error) alert(error.message); else ensureAuthenticated(); 
}

async function handleSignUp() {
    const email = document.getElementById('email').value; 
    const password = document.getElementById('password').value; 
    const { error } = await supabaseClient.auth.signUp({ email, password }); 
    if (error) alert(error.message); else alert("Check email!"); 
}

async function handleSignOut() {
    await supabaseClient.auth.signOut(); 
    location.reload(); 
}

async function ensureAuthenticated() {
    const { data: { session } } = await supabaseClient.auth.getSession(); 
    if (session) {
        document.getElementById('login-form').style.display = 'none'; 
        document.getElementById('logged-in-state').style.display = 'flex'; 
        document.getElementById('user-email').innerText = session.user.email.split('@')[0]; 
        
        await fetchAllPuzzleData(); 
        await fetchUserProgress(); 
        await syncOfflineProgress();
    }
}

async function fetchUserProgress() {
    const { data: { session } } = await supabaseClient.auth.getSession(); 
    if (!session) return; 
    const { data } = await supabaseClient.from('user_progress').select('puzzle_id').eq('user_id', session.user.id); 
    if (data) {
        // Merge cloud data with existing local data
        const cloudPuzzles = data.map(row => String(row.puzzle_id)); 
        completedPuzzles = Array.from(new Set([...completedPuzzles, ...cloudPuzzles]));
        localStorage.setItem('qbuzzle_completed', JSON.stringify(completedPuzzles));
        
        updateProgressUI(); 
        updateStatusUI(); 
        populateAllPuzzlesList();
    }
}

function updateProgressUI() {
    const count = completedPuzzles.length; 
    const percentage = Math.min((count / TOTAL_CHALLENGES) * 100, 100); 
    
    const textEl = document.getElementById('progress-text');
    const maskEl = document.getElementById('progress-mask');
    const container = document.getElementById('badge-container');

    if (textEl) textEl.innerText = `${count} / ${TOTAL_CHALLENGES}`; 
    if (maskEl) maskEl.style.width = (100 - percentage) + '%'; 
    
    if (container) {
        container.innerHTML = ''; 
        const badgeLevelsSorted = [...badgeLevels].sort((a,b) => a.limit - b.limit);

        badgeLevelsSorted.forEach(level => {
            const isEarned = count >= level.limit;
            const fillColor = isEarned ? level.color : 'transparent';
            const strokeColor = isEarned ? 'none' : '#ddd';

            container.innerHTML += `
                <div class="badge-wrapper" title="Unlock at ${level.limit} puzzles">
                    <svg viewBox="0 0 24 24" width="32" height="32" style="overflow: visible;">
                        <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"
                                 fill="${fillColor}" stroke="${strokeColor}" stroke-width="1.5" stroke-linejoin="round"/>
                    </svg>
                </div>
            `;
        });
    }
}

function clearGrid() {
    for(let z=0; z<3; z++) for(let y=0; y<3; y++) for(let x=0; x<3; x++) cube[z][y][x] = null; 
    document.querySelectorAll('.cell').forEach(c => c.style.backgroundColor = '#fff'); 
}

async function validateCube() {
    const btn = document.getElementById('check-btn'); 
    const groups = {}; 
    let emptyCount = 0; 

    for(let z=0; z<3; z++) {
        for(let y=0; y<3; y++) {
            for(let x=0; x<3; x++) {
                const c = cube[z][y][x]; 
                if(!c) { emptyCount++; continue; } 
                if(!groups[c]) groups[c] = []; 
                groups[c].push([x,y,z]); 
            }
        }
    }

    const resDiv = document.getElementById('result'); 
    resDiv.style.display = 'block'; 

    if(emptyCount > 0) {
        resDiv.innerText = `Incomplete: ${emptyCount} blocks left.`; 
        resDiv.className = 'error'; 
        return;
    }

    for (let i = 0; i < 7; i++) {
        const color = colors[i]; 
        const userBlocks = groups[color] || []; 
        let pieceIdx = (i < 6) ? parseInt(document.getElementById(`piece-select-${i}`).value) : 0; 
        const expectedSize = (pieceIdx === 0) ? 3 : 4; 
        
        if (userBlocks.length !== expectedSize || !validPieceSets[pieceIdx].has(normalize(userBlocks))) {
            resDiv.innerText = `Geometry error in piece ${i+1}`; 
            resDiv.className = 'error'; 
            return;
        }
    }

    btn.disabled = true; 
    const puzzleId = generatePuzzleId(); 
    
    // 1. Save locally immediately 
    if (!completedPuzzles.includes(puzzleId)) {
        completedPuzzles.push(puzzleId); 
        localStorage.setItem('qbuzzle_completed', JSON.stringify(completedPuzzles));
        updateProgressUI(); 
        updateStatusUI(); 
        populateAllPuzzlesList();
    }

    // 2. Attempt Sync 
    const { data: { session } } = await supabaseClient.auth.getSession(); 
    if (!session) { 
        resDiv.innerText = "Saved locally! Sign in to sync across devices."; 
        resDiv.className = "success"; 
        btn.disabled = false;
        return; 
    } 

    const { error } = await supabaseClient.from('user_progress').insert([{ puzzle_id: puzzleId, user_id: session.user.id }]); 

    if (!error || error.code === '23505') {
        resDiv.innerText = "Success! Puzzle recorded & synced."; 
        resDiv.className = "success"; 
    } else {
        saveToPendingSync(puzzleId);
        resDiv.innerText = "Saved locally (Offline). Will sync automatically."; 
        resDiv.className = "success"; 
    }
    
    btn.disabled = false; 
}

// PWA Install Prompt
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    document.getElementById('pwa-install-btn').classList.remove('hidden');
});

document.getElementById('pwa-install-btn').addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    document.getElementById('pwa-install-btn').classList.add('hidden');
});

window.onload = initApp;
