class SuikaGameApp {
    constructor() {
        this.games = [];
        this.aiPlayers = [];
        this.manualGame = null;
        this.isRunning = false;
        this.speed = 1;
        this.generation = 0;
        this.autoSave = false;
        this.autoSaveInterval = null;
        this.frameCount = 0; // Add frame counter
        
        this.initializeElements();
        this.setupEventListeners();
        this.createManualGame();
    }
    
    initializeElements() {
        this.elements = {
            gameArea: document.getElementById('gameArea'),
            aiCount: document.getElementById('aiCount'),
            speedSlider: document.getElementById('speedSlider'),
            speedDisplay: document.getElementById('speedDisplay'),
            startBtn: document.getElementById('startBtn'),
            stopBtn: document.getElementById('stopBtn'),
            saveBtn: document.getElementById('saveBtn'),
            loadBtn: document.getElementById('loadBtn'),
            manualBtn: document.getElementById('manualBtn'),
            autoSaveBtn: document.getElementById('autoSaveBtn'),
            exportBestBtn: document.getElementById('exportBestBtn'),
            totalGames: document.getElementById('totalGames'),
            avgScore: document.getElementById('avgScore'),
            highScore: document.getElementById('highScore'),
            generation: document.getElementById('generation'),
            learningLog: document.getElementById('learningLog'),
            clearLogBtn: document.getElementById('clearLogBtn'),
            toggleLogBtn: document.getElementById('toggleLogBtn')
        };
    }
    
    setupEventListeners() {
        this.elements.startBtn.addEventListener('click', () => this.startTraining());
        this.elements.stopBtn.addEventListener('click', () => this.stopTraining());
        this.elements.saveBtn.addEventListener('click', () => this.saveAI());
        this.elements.loadBtn.addEventListener('click', () => this.loadAI());
        this.elements.manualBtn.addEventListener('click', () => this.toggleManualMode());
        this.elements.autoSaveBtn.addEventListener('click', () => this.toggleAutoSave());
        this.elements.exportBestBtn.addEventListener('click', () => this.exportBestAI());
        
        this.elements.speedSlider.addEventListener('input', (e) => {
            this.speed = parseInt(e.target.value);
            this.elements.speedDisplay.textContent = `${this.speed}x`;
            // Update speed for all AI players
            for (const aiPlayer of this.aiPlayers) {
                aiPlayer.game.speed = this.speed;
            }
        });
        
        this.elements.aiCount.addEventListener('change', () => {
            if (!this.isRunning) {
                this.updateAICount();
            }
        });
        
        // Log control event listeners
        this.elements.clearLogBtn.addEventListener('click', () => this.clearLog());
        this.elements.toggleLogBtn.addEventListener('click', () => this.toggleLogVisibility());
    }
    
    createManualGame() {
        const container = this.createGameContainer('Manual', true);
        const canvas = container.querySelector('canvas');
        this.manualGame = new Game(canvas, true);
        
        // Setup manual controls
        canvas.addEventListener('mousemove', (e) => {
            if (this.manualGame && !this.manualGame.isGameOver) {
                const rect = canvas.getBoundingClientRect();
                const x = e.clientX - rect.left;
                this.manualGame.setDropX(x);
            }
        });
        
        canvas.addEventListener('click', () => {
            if (this.manualGame && !this.manualGame.isGameOver) {
                this.manualGame.dropNumber();
            }
        });
        
        this.games.push(this.manualGame);
        this.render();
    }
    
    createGameContainer(title, isManual = false) {
        const container = document.createElement('div');
        container.className = 'game-container';
        container.innerHTML = `
            <div class="game-info">${title}</div>
            <canvas width="200" height="400"></canvas>
        `;
        this.elements.gameArea.appendChild(container);
        return container;
    }
    
    updateAICount() {
        const count = parseInt(this.elements.aiCount.value);
        const currentCount = this.aiPlayers.length;
        
        if (count > currentCount) {
            // Add new AI players
            for (let i = currentCount; i < count; i++) {
                const container = this.createGameContainer(`AI ${i + 1}`);
                const canvas = container.querySelector('canvas');
                const game = new Game(canvas, false);
                const aiPlayer = this.createAIPlayer(i, game);
                
                this.games.push(game);
                this.aiPlayers.push(aiPlayer);
            }
        } else if (count < currentCount) {
            // Remove AI players
            for (let i = currentCount - 1; i >= count; i--) {
                const container = this.elements.gameArea.children[i + 1]; // +1 for manual game
                container.remove();
                
                this.games.pop();
                this.aiPlayers.pop();
            }
        }
    }
    
    createAIPlayer(id, game) {
        const aiPlayer = new AIPlayer(id, game);
        // Pass speed reference to AI
        aiPlayer.game.speed = this.speed;
        return aiPlayer;
    }
    
    startTraining() {
        if (this.isRunning) return;
        
        this.isRunning = true;
        this.elements.startBtn.disabled = true;
        this.elements.stopBtn.disabled = false;
        this.elements.aiCount.disabled = true;
        
        if (this.aiPlayers.length === 0) {
            this.updateAICount();
        }
        
        this.generation++;
        
        // Initialize learning log with start message
        this.addLogEntry('学習を開始しました', 'info');
        this.addLogEntry(`${this.aiPlayers.length}体のAIが学習を開始`, 'strategy');
        
        // Output initial learning status
        this.outputQuickLearningUpdate();
        
        this.animate();
    }
    
    stopTraining() {
        this.isRunning = false;
        this.elements.startBtn.disabled = false;
        this.elements.stopBtn.disabled = true;
        this.elements.aiCount.disabled = false;
    }
    
    animate() {
        if (!this.isRunning) return;
        
        // Optimized update for high speeds
        const updateSteps = Math.min(this.speed, 100); // Cap at 100x
        const renderInterval = Math.max(1, Math.floor(60 / updateSteps)); // Adaptive rendering
        
        // Update games multiple times based on speed
        for (let i = 0; i < updateSteps; i++) {
            // Update AI players (batched for performance)
            for (const aiPlayer of this.aiPlayers) {
                aiPlayer.update();
                aiPlayer.decayEpsilon();
            }
            
            // Update games
            for (const game of this.games) {
                game.update();
            }
            
            // Periodic knowledge sharing (less frequent at high speeds)
            if (this.frameCount % Math.max(300, Math.floor(3000 / updateSteps)) === 0 && this.aiPlayers.length > 1) {
                this.shareKnowledgeBetweenAIs();
            }
            
            this.frameCount++;
        }
        
        // Render less frequently at high speeds for performance
        if (this.frameCount % renderInterval === 0) {
            this.render();
        }
        
        // Update statistics less frequently at high speeds
        if (this.frameCount % Math.max(30, Math.floor(300 / updateSteps)) === 0) {
            this.updateStats();
        }
        
        // Periodic learning log output (more frequent)
        const logInterval = Math.max(600, Math.floor(6000 / updateSteps)); // Every 10 seconds at 1x, more frequent at high speeds
        if (this.frameCount % logInterval === 0) {
            this.outputLearningLogs();
        }
        
        // Also output on significant events - more frequent
        if (this.frameCount % 60 === 0) { // Every 1 second at 60fps
            this.outputQuickLearningUpdate();
        }
        
        requestAnimationFrame(() => this.animate());
    }
    
    render() {
        for (const game of this.games) {
            game.render();
        }
    }
    
    updateStats() {
        let totalGames = 0;
        let totalScore = 0;
        let highScore = 0;
        
        for (const aiPlayer of this.aiPlayers) {
            const stats = aiPlayer.getStats();
            totalGames += stats.gamesPlayed;
            totalScore += stats.totalScore;
            highScore = Math.max(highScore, stats.highScore);
        }
        
        this.elements.totalGames.textContent = totalGames;
        this.elements.avgScore.textContent = totalGames > 0 ? Math.round(totalScore / totalGames) : 0;
        this.elements.highScore.textContent = highScore;
        this.elements.generation.textContent = this.generation;
    }
    
    toggleManualMode() {
        if (this.manualGame) {
            this.manualGame.init();
            this.render();
        }
    }
    
    toggleAutoSave() {
        this.autoSave = !this.autoSave;
        this.elements.autoSaveBtn.textContent = `自動保存: ${this.autoSave ? 'ON' : 'OFF'}`;
        
        if (this.autoSave) {
            this.autoSaveInterval = setInterval(() => {
                this.saveAI(true);
            }, 60000); // Save every minute
        } else {
            if (this.autoSaveInterval) {
                clearInterval(this.autoSaveInterval);
                this.autoSaveInterval = null;
            }
        }
    }
    
    saveAI(isAutoSave = false) {
        if (this.aiPlayers.length === 0) {
            alert('保存するAIデータがありません');
            return;
        }
        
        try {
            const saveData = {
                generation: this.generation,
                aiPlayers: this.aiPlayers.map(ai => {
                    const state = ai.saveState();
                    return {
                        weights1: state.weights1,
                        weights2: state.weights2,
                        bias1: state.bias1,
                        bias2: state.bias2,
                        epsilon: state.epsilon,
                        stats: state.stats
                    };
                }),
                timestamp: new Date().toISOString(),
                version: '1.0'
            };
            
            const filename = isAutoSave ? 
                `suika_ai_autosave_${Date.now()}.json` : 
                `suika_ai_save_${Date.now()}.json`;
            
            const jsonString = JSON.stringify(saveData, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            if (!isAutoSave) {
                alert('AIデータを保存しました');
            }
        } catch (error) {
            console.error('保存エラー:', error);
            alert('AIデータの保存に失敗しました: ' + error.message);
        }
    }
    
    loadAI() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const saveData = JSON.parse(event.target.result);
                    
                    // Validate save data structure
                    if (!saveData.aiPlayers || !Array.isArray(saveData.aiPlayers)) {
                        throw new Error('無効なAIデータ形式です');
                    }
                    
                    // Load generation
                    this.generation = saveData.generation || 0;
                    
                    // Update AI count if needed
                    const requiredCount = saveData.aiPlayers.length;
                    if (requiredCount !== this.aiPlayers.length) {
                        this.elements.aiCount.value = Math.min(requiredCount, 100); // Max 100
                        this.updateAICount();
                    }
                    
                    // Load AI states
                    for (let i = 0; i < Math.min(saveData.aiPlayers.length, this.aiPlayers.length); i++) {
                        const aiData = saveData.aiPlayers[i];
                        
                        // Validate AI data structure
                        if (!aiData.weights1 || !aiData.weights2 || !aiData.bias1 || !aiData.bias2) {
                            console.warn(`AI ${i} のデータが不完全です、スキップします`);
                            continue;
                        }
                        
                        this.aiPlayers[i].loadState(aiData);
                    }
                    
                    this.updateStats();
                    alert('AIデータを読み込みました');
                } catch (error) {
                    console.error('読み込みエラー:', error);
                    alert('AIデータの読み込みに失敗しました: ' + error.message);
                }
            };
            reader.onerror = () => {
                alert('ファイルの読み込みに失敗しました');
            };
            reader.readAsText(file);
        };
        
        input.click();
    }
    
    // Export best AI
    exportBestAI() {
        if (this.aiPlayers.length === 0) {
            alert('エクスポートするAIがありません');
            return;
        }
        
        try {
            let bestAI = this.aiPlayers[0];
            let bestScore = bestAI.highScore;
            
            for (const aiPlayer of this.aiPlayers) {
                if (aiPlayer.highScore > bestScore) {
                    bestAI = aiPlayer;
                    bestScore = aiPlayer.highScore;
                }
            }
            
            const aiState = bestAI.saveState();
            const bestData = {
                generation: this.generation,
                aiPlayer: {
                    weights1: aiState.weights1,
                    weights2: aiState.weights2,
                    bias1: aiState.bias1,
                    bias2: aiState.bias2,
                    epsilon: aiState.epsilon,
                    stats: aiState.stats
                },
                timestamp: new Date().toISOString(),
                version: '1.0',
                stats: {
                    totalAI: this.aiPlayers.length,
                    bestScore: bestScore,
                    avgScore: this.aiPlayers.reduce((sum, ai) => sum + ai.getStats().averageScore, 0) / this.aiPlayers.length
                }
            };
            
            const jsonString = JSON.stringify(bestData, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `suika_best_ai_gen${this.generation}_score${bestScore}_${Date.now()}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            alert(`最適AIをエクスポートしました (最高スコア: ${bestScore})`);
        } catch (error) {
            console.error('エクスポートエラー:', error);
            alert('AIのエクスポートに失敗しました: ' + error.message);
        }
    }
    
    // Share knowledge between AI players
    shareKnowledgeBetweenAIs() {
        if (this.aiPlayers.length < 2) return;
        
        // Sort AI players by performance
        const sortedAIs = [...this.aiPlayers].sort((a, b) => {
            const aAvg = a.gamesPlayed > 0 ? a.totalScore / a.gamesPlayed : 0;
            const bAvg = b.gamesPlayed > 0 ? b.totalScore / b.gamesPlayed : 0;
            return bAvg - aAvg;
        });
        
        // Share knowledge from top performers to others
        for (let i = 0; i < sortedAIs.length - 1; i++) {
            for (let j = i + 1; j < sortedAIs.length; j++) {
                if (Math.random() < 0.3) { // 30% chance to share
                    sortedAIs[i].shareKnowledge(sortedAIs[j]);
                }
            }
        }
    }
    
    // Output learning logs in Japanese to browser
    outputLearningLogs() {
        const logContainer = this.elements.learningLog;
        const timestamp = new Date().toLocaleTimeString('ja-JP');
        
        // Add header entry
        this.addLogEntry(`=== AI学習ログ (${timestamp}) ===`, 'info');
        
        for (const aiPlayer of this.aiPlayers) {
            const log = aiPlayer.getLearningLog();
            
            // AI header
            this.addLogEntry(`--- AI ${log.AI_ID} ---`, 'info');
            
            // Add learned strategies in the requested format
            if (log.学習した戦略 && log.学習した戦略.length > 0) {
                log.学習した戦略.forEach(strategy => {
                    this.addLogEntry(`${strategy}`, 'strategy');
                });
            }
            
            // Add basic learning info
            this.addLogEntry(`${log.学習世代}世代の学習を完了`, 'info');
            this.addLogEntry(`平均スコア${log.平均スコア}を達成`, 'info');
            
            // Add specific learning achievements
            if (log.最高スコア > 1000) {
                this.addLogEntry(`高得点戦略を学習しました`, 'strategy');
            }
            if (log.戦略的傾向 && log.戦略的傾向.length > 0) {
                log.戦略的傾向.forEach(tendency => {
                    if (tendency.includes('配置')) {
                        this.addLogEntry(`${tendency}`, 'strategy');
                    }
                });
            }
        }
        
        // Auto-scroll to bottom
        logContainer.scrollTop = logContainer.scrollHeight;
        
        // Keep only last 30 entries to prevent memory issues
        this.trimLogEntries(30);
    }
    
    // Quick learning update for more frequent feedback
    outputQuickLearningUpdate() {
        for (const aiPlayer of this.aiPlayers) {
            const stats = aiPlayer.getStats();
            const strategies = aiPlayer.getLearnedStrategies();
            
            // Always output current AI status
            this.addLogEntry(`AI ${stats.id}: 学習中 (世代${stats.gamesPlayed})`, 'info');
            
            // Output recent learning achievements
            if (stats.gamesPlayed > 0 && stats.gamesPlayed % 5 === 0) {
                this.addLogEntry(`AI ${stats.id}: ${stats.gamesPlayed}回の学習を完了`, 'info');
            }
            
            // Output newly learned strategies
            if (strategies && strategies.length > 0) {
                const recentStrategy = strategies[strategies.length - 1];
                if (recentStrategy && !recentStrategy.includes('まだ')) {
                    this.addLogEntry(`AI ${stats.id}: ${recentStrategy}`, 'strategy');
                }
            }
            
            // Output score achievements
            if (stats.highScore > 0 && stats.highScore % 500 === 0 && stats.highScore >= 500) {
                this.addLogEntry(`AI ${stats.id}: ${stats.highScore}点の高得点戦略を学習しました`, 'strategy');
            }
        }
    }
    
    // Add log entry to browser display
    addLogEntry(message, type = 'info') {
        const logContainer = this.elements.learningLog;
        const entry = document.createElement('div');
        entry.className = `log-entry ${type}`;
        entry.textContent = message;
        logContainer.appendChild(entry);
    }
    
    // Clear log entries
    clearLog() {
        const logContainer = this.elements.learningLog;
        logContainer.innerHTML = '<div class="log-entry">ログがクリアされました</div>';
    }
    
    // Toggle log visibility
    toggleLogVisibility() {
        const logContainer = document.querySelector('.learning-log-container');
        const logContent = this.elements.learningLog;
        
        if (logContent.style.display === 'none') {
            logContent.style.display = 'block';
            logContainer.style.maxHeight = '400px';
        } else {
            logContent.style.display = 'none';
            logContainer.style.maxHeight = '60px';
        }
    }
    
    // Trim log entries to prevent memory issues
    trimLogEntries(maxEntries) {
        const logContainer = this.elements.learningLog;
        const entries = logContainer.children;
        
        if (entries.length > maxEntries) {
            const toRemove = entries.length - maxEntries;
            for (let i = 0; i < toRemove; i++) {
                logContainer.removeChild(entries[i]);
            }
        }
    }
}

// Initialize app when page loads
document.addEventListener('DOMContentLoaded', () => {
    const app = new SuikaGameApp();
    
    // Make app globally accessible for debugging
    window.suikaApp = app;
});
