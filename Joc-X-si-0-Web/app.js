/* Joc X și 0 – vanilla JS
   Funcționalități:
   - 2 jucători pe același ecran sau contra AI (Easy/Impossible)
   - Scoruri persistente (localStorage)
   - Accesibilitate (aria-live, rol grid, butoane navigabile)
   - Comentarii explicative la fiecare logică importantă
*/

(() => {
    // Elemente din DOM
    const boardEl = document.getElementById("board");
    const cells = Array.from(boardEl.querySelectorAll(".cell"));
    const statusEl = document.getElementById("status");
    const modeEl = document.getElementById("mode");
    const btnResetGame = document.getElementById("resetGame");
    const btnResetScores = document.getElementById("resetScores");

    const scoreXEl = document.getElementById("scoreX");
    const scoreOEl = document.getElementById("scoreO");
    const scoreDrawEl = document.getElementById("scoreDraw");

    // Starea jocului
    let board = Array(9).fill(null); // 'X' | 'O' | null
    let currentPlayer = "X";
    let gameActive = true;
    let mode = modeEl.value; // 'human' | 'ai-easy' | 'ai-hard'

    // Scoruri (persistente)
    const SCORE_KEY = "jx0_scores_v1";
    let scores = loadScores();

    renderScores();
    updateStatus();

    // Evenimente UI
    boardEl.addEventListener("click", onCellClick);
    boardEl.addEventListener("keydown", onCellKeydown);
    modeEl.addEventListener("change", () => {
        mode = modeEl.value;
        startNewGame(/* keepScores */ true);
    });
    btnResetGame.addEventListener("click", () => startNewGame(true));
    btnResetScores.addEventListener("click", resetScores);

    // ====== Handlers ======

    function onCellClick(e) {
        const btn = e.target.closest(".cell");
        if (!btn) return;

        const idx = Number(btn.dataset.cellIndex);
        // Nu permite mutări dacă jocul s-a terminat sau dacă e rândul AI-ului
        if (!gameActive) return;
        if (board[idx] !== null) return;
        if (isAITurn()) return;

        placeMark(idx, currentPlayer);
        evaluateTurn();

        // Dacă urmează AI-ul și jocul încă e activ, mută AI-ul
        if (gameActive && isAITurn()) {
            window.setTimeout(aiMove, mode === "ai-easy" ? 240 : 60);
        }
    }

    // Navigare cu tastele săgeți + Enter/Space pentru a plasa marca
    function onCellKeydown(e) {
        const focusIdx = Number(document.activeElement?.dataset?.cellIndex ?? -1);
        if (Number.isNaN(focusIdx) || focusIdx < 0) return;

        const row = Math.floor(focusIdx / 3), col = focusIdx % 3;

        const moveFocus = (r, c) => {
            const idx = r * 3 + c;
            const target = cells[idx];
            if (target) target.focus();
        };

        switch (e.key) {
            case "ArrowUp":
                e.preventDefault();
                moveFocus(Math.max(0, row - 1), col);
                break;
            case "ArrowDown":
                e.preventDefault();
                moveFocus(Math.min(2, row + 1), col);
                break;
            case "ArrowLeft":
                e.preventDefault();
                moveFocus(row, Math.max(0, col - 1));
                break;
            case "ArrowRight":
                e.preventDefault();
                moveFocus(row, Math.min(2, col + 1));
                break;
            case "Enter":
            case " ":
                e.preventDefault();
                // Simulăm click – doar dacă e permis
                if (!gameActive || isAITurn()) return;
                if (board[focusIdx] === null) {
                    placeMark(focusIdx, currentPlayer);
                    evaluateTurn();
                    if (gameActive && isAITurn()) {
                        window.setTimeout(aiMove, mode === "ai-easy" ? 240 : 60);
                    }
                }
                break;
        }
    }

    // ====== Logica de joc ======

    function startNewGame(keepScores = true) {
        board = Array(9).fill(null);
        currentPlayer = "X";
        gameActive = true;
        cells.forEach(c => {
            c.textContent = "";
            c.classList.remove("played", "win");
            c.disabled = false;
        });
        updateStatus();

        // În mod AI, începe mereu X (uman) pentru claritate
        // (ușor de schimbat dacă vrei un toggle ulterior)
        if (!keepScores) {
            scores = { X: 0, O: 0, D: 0 };
            saveScores();
            renderScores();
        }
    }

    function placeMark(index, player) {
        board[index] = player;
        const cell = cells[index];
        cell.textContent = player;
        cell.classList.add("played");
        cell.setAttribute("aria-label", `Celula ${index + 1}: ${player}`);
    }

    function evaluateTurn() {
        const result = getGameResult(board);
        if (result.status === "win") {
            gameActive = false;
            highlightWin(result.combo);
            statusEl.textContent = `A câștigat ${result.winner}!`;
            // Scoruri
            if (result.winner === "X") scores.X++;
            else scores.O++;
            saveScores();
            renderScores();
            // Blochează restul celulelor
            cells.forEach(c => (c.disabled = true));
            return;
        }
        if (result.status === "draw") {
            gameActive = false;
            statusEl.textContent = "Remiză!";
            scores.D++;
            saveScores();
            renderScores();
            cells.forEach(c => (c.disabled = true));
            return;
        }
        // Schimbă jucătorul
        currentPlayer = currentPlayer === "X" ? "O" : "X";
        updateStatus();
    }

    function updateStatus() {
        if (!gameActive) return;
        statusEl.textContent = `Tură: ${currentPlayer}`;
    }

    function highlightWin(combo) {
        combo.forEach(i => cells[i].classList.add("win"));
    }

    function isAITurn() {
        return (mode === "ai-easy" || mode === "ai-hard") && currentPlayer === "O";
        // NOTĂ: în această versiune, omul joacă mereu cu X.
    }

    // ====== AI ======

    function aiMove() {
        if (!gameActive) return;

        const empty = emptyIndices(board);
        if (empty.length === 0) return;

        let moveIndex;

        if (mode === "ai-easy") {
            // Mutare aleatoare pe un loc liber (strategie ușoară)
            const r = Math.floor(Math.random() * empty.length);
            moveIndex = empty[r];
        } else {
            // Minimax cu alpha-beta pentru AI "Impossible" (O joacă optim)
            moveIndex = bestMoveMinimax(board, "O").index;
        }

        placeMark(moveIndex, "O");
        evaluateTurn();
    }

    function emptyIndices(b) {
        const out = [];
        for (let i = 0; i < 9; i++) if (b[i] === null) out.push(i);
        return out;
    }

    // Evaluează tabla: win/draw/ongoing + combo câștigătoare
    function getGameResult(b) {
        const WINS = [
            [0, 1, 2], [3, 4, 5], [6, 7, 8],
            [0, 3, 6], [1, 4, 7], [2, 5, 8],
            [0, 4, 8], [2, 4, 6],
        ];
        for (const line of WINS) {
            const [a, b2, c] = line;
            if (b[a] && b[a] === b[b2] && b[a] === b[c]) {
                return { status: "win", winner: b[a], combo: line };
            }
        }
        if (b.every(v => v !== null)) return { status: "draw" };
        return { status: "ongoing" };
    }

    // Minimax + alpha-beta: maximizează scorul pentru 'O', minimizează pentru 'X'.
    // Returnează { index, score } pentru cea mai bună mutare a jucătorului curent.
    function bestMoveMinimax(b, player) {
        // Scoruri: O câștigă => +10, X câștigă => -10, remiză => 0.
        // Folosim adâncimea pentru a prefera câștigurile rapide / înfrângerile întârziate.
        const res = minimax(b, player, 0, -Infinity, Infinity);
        return res;
    }

    function minimax(b, player, depth, alpha, beta) {
        const result = getGameResult(b);
        if (result.status === "win") {
            const score = result.winner === "O" ? 10 - depth : depth - 10;
            return { index: -1, score };
        }
        if (result.status === "draw") {
            return { index: -1, score: 0 };
        }

        const isMax = player === "O";
        let best = { index: -1, score: isMax ? -Infinity : Infinity };

        for (const idx of emptyIndices(b)) {
            b[idx] = player; // face mutarea
            const nextPlayer = player === "O" ? "X" : "O";
            const evalRes = minimax(b, nextPlayer, depth + 1, alpha, beta);
            b[idx] = null; // demutare

            // Actualizează cel mai bun rezultat
            if (isMax) {
                if (evalRes.score > best.score) best = { index: idx, score: evalRes.score };
                alpha = Math.max(alpha, evalRes.score);
            } else {
                if (evalRes.score < best.score) best = { index: idx, score: evalRes.score };
                beta = Math.min(beta, evalRes.score);
            }
            // Tăiere alpha-beta pentru performanță
            if (beta <= alpha) break;
        }

        return best;
    }

    // ====== Scoruri persistente ======

    function loadScores() {
        try {
            const raw = localStorage.getItem(SCORE_KEY);
            if (!raw) return { X: 0, O: 0, D: 0 };
            const obj = JSON.parse(raw);
            return {
                X: Number(obj.X) || 0,
                O: Number(obj.O) || 0,
                D: Number(obj.D) || 0
            };
        } catch {
            return { X: 0, O: 0, D: 0 };
        }
    }

    function saveScores() {
        localStorage.setItem(SCORE_KEY, JSON.stringify(scores));
    }

    function renderScores() {
        scoreXEl.textContent = String(scores.X);
        scoreOEl.textContent = String(scores.O);
        scoreDrawEl.textContent = String(scores.D);
    }

    function resetScores() {
        scores = { X: 0, O: 0, D: 0 };
        saveScores();
        renderScores();
    }

    // Expune o funcție utilă în consola browserului (debug)
    window.__jx0_state = () => ({ board: [...board], currentPlayer, gameActive, mode, scores });
})();
