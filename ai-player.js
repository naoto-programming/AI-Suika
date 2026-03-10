class AIPlayer {
    constructor(id, game) {
        this.id = id;
        this.game = game;
        
        // Neural network parameters
        this.inputSize = 26; // Expanded input size for new mechanics
        this.hiddenSize = 32;
        this.outputSize = 21; // 20 positions + 1 wait action
        
        // Initialize neural network weights
        this.weights1 = this.randomMatrix(this.inputSize, this.hiddenSize);
        this.weights2 = this.randomMatrix(this.hiddenSize, this.outputSize);
        this.bias1 = this.randomArray(this.hiddenSize);
        this.bias2 = this.randomArray(this.outputSize);
        
        // Learning parameters
        this.learningRate = 0.01;
        this.epsilon = 0.1; // Exploration rate
        this.discountFactor = 0.95;
        
        // Memory for experience replay
        this.memory = [];
        this.maxMemorySize = 1000;
        
        // Statistics
        this.totalScore = 0;
        this.gamesPlayed = 0;
        this.highScore = 0;
        
        // Current game state
        this.currentAction = null;
        this.actionTimer = 0;
        this.lastState = null;
        this.lastAction = null;
        
        // Action timing control - optimized for high-speed training
        this.minActionDelay = 15; // Reduced for faster response (0.25 seconds at 60fps)
        this.maxActionDelay = 30; // Reduced for faster response (0.5 seconds at 60fps)
        
        // Position diversity tracking
        this.recentPositions = [];
        this.maxRecentPositions = 10; // Track last 10 positions
    }
    
    randomMatrix(rows, cols) {
        const matrix = [];
        for (let i = 0; i < rows; i++) {
            matrix[i] = [];
            for (let j = 0; j < cols; j++) {
                matrix[i][j] = (Math.random() - 0.5) * 2;
            }
        }
        return matrix;
    }
    
    randomArray(size) {
        const array = [];
        for (let i = 0; i < size; i++) {
            array[i] = (Math.random() - 0.5) * 2;
        }
        return array;
    }
    
    // Convert game state to neural network input
    stateToInput(state) {
        const input = new Array(this.inputSize).fill(0);
        
        if (state.numbers.length > 0) {
            // Sort numbers by y position (highest first) for better state representation
            const sortedNumbers = [...state.numbers].sort((a, b) => a.y - b.y);
            
            // Add information about existing numbers (up to 5 numbers)
            for (let i = 0; i < Math.min(5, sortedNumbers.length); i++) {
                const num = sortedNumbers[i];
                input[i * 4] = num.x;
                input[i * 4 + 1] = num.y;
                input[i * 4 + 2] = Math.log2(num.value) / 11; // Normalize by log2(2048)
                input[i * 4 + 3] = num.radius;
            }
        }
        
        // Add next number info
        input[16] = Math.log2(state.nextNumber) / 11;
        input[17] = state.dropX;
        input[18] = state.score / 10000; // Normalize score
        input[19] = state.isGameOver ? 1 : 0;
        input[20] = (state.gameOverTimer || 0) / 60; // Normalize game over timer
        
        // New game mechanics inputs
        input[21] = (state.comboCount || 0) / 10; // Normalize combo count
        input[22] = (state.gameTime || 0) / 3600; // Normalize game time (60 seconds)
        input[23] = (state.objectCount || 0) / 20; // Normalize object count
        input[24] = (state.highValueBonus || 0) / 1000; // Normalize high value bonus
        input[25] = (state.perfectPlacementBonus || 0) / 100; // Normalize placement bonus
        
        return input;
    }
    
    // Neural network forward pass
    forward(input) {
        // Hidden layer
        const hidden = [];
        for (let i = 0; i < this.hiddenSize; i++) {
            let sum = this.bias1[i];
            for (let j = 0; j < this.inputSize; j++) {
                sum += input[j] * this.weights1[j][i];
            }
            hidden[i] = Math.tanh(sum);
        }
        
        // Output layer
        const output = [];
        for (let i = 0; i < this.outputSize; i++) {
            let sum = this.bias2[i];
            for (let j = 0; j < this.hiddenSize; j++) {
                sum += hidden[j] * this.weights2[j][i];
            }
            output[i] = Math.tanh(sum);
        }
        
        return { hidden, output };
    }
    
    // Choose action based on current state
    chooseAction(state) {
        const input = this.stateToInput(state);
        const { output } = this.forward(input);
        
        let action;
        if (Math.random() < this.epsilon) {
            // Explore: random action with position diversity
            action = Math.floor(Math.random() * this.outputSize);
        } else {
            // Exploit: best action with position diversity
            const modifiedOutput = [...output];
            
            // Add penalty for recently used positions to encourage diversity
            if (this.recentPositions && this.recentPositions.length > 0) {
                for (let i = 0; i < 20; i++) { // Only for drop positions, not wait
                    const positionPenalty = this.recentPositions.filter(pos => pos === i).length * 0.1;
                    modifiedOutput[i] -= positionPenalty;
                }
            }
            
            action = this.argmax(modifiedOutput);
        }
        
        return action;
    }
    
    argmax(array) {
        let maxIndex = 0;
        let maxValue = array[0];
        for (let i = 1; i < array.length; i++) {
            if (array[i] > maxValue) {
                maxValue = array[i];
                maxIndex = i;
            }
        }
        return maxIndex;
    }
    
    // Convert action to drop position or wait
    actionToPosition(action) {
        if (action === 20) {
            // Wait action
            return null;
        }
        return (action / 19) * this.game.width;
    }
    
    // Store experience
    storeExperience(state, action, reward, nextState, gameOver) {
        this.memory.push({
            state: this.stateToInput(state),
            action: action,
            reward: reward,
            nextState: this.stateToInput(nextState),
            gameOver: gameOver
        });
        
        if (this.memory.length > this.maxMemorySize) {
            this.memory.shift();
        }
    }
    
    // Train neural network
    train() {
        if (this.memory.length < 10) return;
        
        // Sample random experiences
        const batchSize = Math.min(32, this.memory.length);
        const batch = [];
        for (let i = 0; i < batchSize; i++) {
            const index = Math.floor(Math.random() * this.memory.length);
            batch.push(this.memory[index]);
        }
        
        for (const experience of batch) {
            const { state, action, reward, nextState, gameOver } = experience;
            
            // Calculate target
            const { output: currentOutput } = this.forward(state);
            let target = [...currentOutput];
            
            if (!gameOver) {
                const { output: nextOutput } = this.forward(nextState);
                const maxNextQ = Math.max(...nextOutput);
                target[action] = reward + this.discountFactor * maxNextQ;
            } else {
                target[action] = reward;
            }
            
            // Backpropagation (simplified)
            this.updateWeights(state, target);
        }
    }
    
    // Update weights using gradient descent (simplified)
    updateWeights(input, target) {
        const { hidden, output } = this.forward(input);
        
        // Calculate output layer errors
        const outputErrors = [];
        for (let i = 0; i < this.outputSize; i++) {
            outputErrors[i] = (target[i] - output[i]) * (1 - output[i] * output[i]);
        }
        
        // Update output layer weights
        for (let i = 0; i < this.hiddenSize; i++) {
            for (let j = 0; j < this.outputSize; j++) {
                this.weights2[i][j] += this.learningRate * outputErrors[j] * hidden[i];
            }
        }
        
        // Update output layer biases
        for (let i = 0; i < this.outputSize; i++) {
            this.bias2[i] += this.learningRate * outputErrors[i];
        }
        
        // Calculate hidden layer errors
        const hiddenErrors = [];
        for (let i = 0; i < this.hiddenSize; i++) {
            let error = 0;
            for (let j = 0; j < this.outputSize; j++) {
                error += outputErrors[j] * this.weights2[i][j];
            }
            hiddenErrors[i] = error * (1 - hidden[i] * hidden[i]);
        }
        
        // Update input layer weights
        for (let i = 0; i < this.inputSize; i++) {
            for (let j = 0; j < this.hiddenSize; j++) {
                this.weights1[i][j] += this.learningRate * hiddenErrors[j] * input[i];
            }
        }
        
        // Update hidden layer biases
        for (let i = 0; i < this.hiddenSize; i++) {
            this.bias1[i] += this.learningRate * hiddenErrors[i];
        }
    }
    
    // Calculate reward
    calculateReward(state, nextState, gameOver) {
        let reward = 0;
        
        // Score reward - balanced scoring
        const scoreDiff = nextState.score - state.score;
        reward += scoreDiff / 200; // Reduced from /100 to prevent overemphasis
        
        // Enhanced merge reward with combo awareness
        if (scoreDiff > 0) {
            reward += 0.5 + (scoreDiff / 300); // More balanced merge reward
            
            // Combo bonus reward
            if (nextState.comboCount > 1) {
                reward += Math.min(nextState.comboCount * 0.2, 1.0); // Capped combo bonus
            }
        }
        
        // Game over penalty - significant but not overwhelming
        if (gameOver) {
            reward -= 50; // Reduced from 150 to prevent excessive penalty
        }
        
        // Enhanced border violation penalty
        const currentViolationTimer = nextState.gameOverTimer || 0;
        const previousViolationTimer = state.gameOverTimer || 0;
        if (currentViolationTimer > previousViolationTimer) {
            reward -= 0.3 * (currentViolationTimer - previousViolationTimer); // Reduced from 0.8
        }
        
        // Height penalty - discourage stacking too high
        let maxHeight = 0;
        let totalHeight = 0;
        let numberCount = 0;
        
        for (const num of nextState.numbers) {
            const heightFromBottom = this.game.height - (num.y + num.radius);
            maxHeight = Math.max(maxHeight, heightFromBottom);
            totalHeight += heightFromBottom;
            numberCount++;
        }
        
        // More balanced height penalties
        if (numberCount > 0) {
            const avgHeight = totalHeight / numberCount;
            if (maxHeight > this.game.height - 60) { // Less strict threshold
                reward -= 0.2; // Reduced from 0.5
            }
            if (avgHeight > this.game.height - 100) {
                reward -= 0.1; // Reduced from 0.3
            }
        }
        
        // Object count management - more balanced rewards
        const optimalCount = 10; // Increased optimal count
        const countDiff = Math.abs(nextState.objectCount - optimalCount);
        if (countDiff <= 3) {
            reward += 0.1; // Reduced bonus for optimal count
        } else if (countDiff > 12) {
            reward -= 0.15; // Reduced penalty for too many objects
        }
        
        // Strategic positioning bonus
        const positionBonus = this.calculatePositionBonus(state, nextState);
        reward += positionBonus * 0.8; // Reduced positioning reward
        
        // High value creation bonus
        if (nextState.highValueBonus > (state.highValueBonus || 0)) {
            reward += (nextState.highValueBonus - (state.highValueBonus || 0)) / 200; // Reduced
        }
        
        // Perfect placement bonus
        if (nextState.perfectPlacementBonus > (state.perfectPlacementBonus || 0)) {
            reward += (nextState.perfectPlacementBonus - (state.perfectPlacementBonus || 0)) / 100; // Reduced
        }
        
        // Survival reward - encourage longer games
        if (!gameOver) {
            reward += 0.02; // Reduced from 0.03
        }
        
        // Wait action penalty - allow strategic waiting
        if (this.lastAction === 20) {
            reward -= 0.02; // Further reduced from 0.05
        }
        
        // Combo potential bonus - reward for setting up future merges
        const comboPotential = this.calculateComboPotential(nextState);
        reward += comboPotential * 0.1; // Reduced from 0.2
        
        // Stability bonus - reward for stable configurations
        const stabilityBonus = this.calculateStabilityBonus(nextState);
        reward += stabilityBonus * 0.15;
        
        return reward;
    }
    
    // Calculate potential for future combos
    calculateComboPotential(state) {
        let potential = 0;
        const valueGroups = {};
        
        // Group numbers by value
        for (const num of state.numbers) {
            if (!valueGroups[num.value]) {
                valueGroups[num.value] = [];
            }
            valueGroups[num.value].push(num);
        }
        
        // Check for merge opportunities
        for (const [value, numbers] of Object.entries(valueGroups)) {
            if (numbers.length >= 2) {
                // Calculate how close same-value numbers are
                for (let i = 0; i < numbers.length - 1; i++) {
                    for (let j = i + 1; j < numbers.length; j++) {
                        const distance = Math.sqrt(
                            Math.pow(numbers[i].x - numbers[j].x, 2) + 
                            Math.pow(numbers[i].y - numbers[j].y, 2)
                        );
                        if (distance < (numbers[i].radius + numbers[j].radius) * 3) {
                            potential += 0.5;
                        }
                    }
                }
            }
        }
        
        return Math.min(potential, 2);
    }
    
    // Calculate bonus for creating empty space
    calculateEmptySpaceBonus(state) {
        if (state.numbers.length < 3) return 0;
        
        let bonus = 0;
        for (let i = 0; i < state.numbers.length - 1; i++) {
            for (let j = i + 1; j < state.numbers.length; j++) {
                const num1 = state.numbers[i];
                const num2 = state.numbers[j];
                const distance = Math.sqrt(
                    Math.pow(num2.x - num1.x, 2) + 
                    Math.pow(num2.y - num1.y, 2)
                );
                
                // Bonus for keeping numbers well-spaced
                if (distance > (num1.radius + num2.radius) * 2) {
                    bonus += 0.1;
                }
            }
        }
        return Math.min(bonus, 0.5);
    }
    
    // Calculate bonus for strategic positioning
    calculatePositionBonus(prevState, nextState) {
        let bonus = 0;
        
        // Check if next number can be placed well
        if (nextState.nextNumber) {
            const nextRadius = this.game.getNumberRadius(nextState.nextNumber);
            
            // Check if there's good space for the next number
            let goodPositions = 0;
            for (let x = nextRadius; x < this.game.width - nextRadius; x += 20) {
                let canPlace = true;
                for (const num of nextState.numbers) {
                    const distance = Math.abs(num.x - x);
                    if (distance < num.radius + nextRadius + 5) {
                        canPlace = false;
                        break;
                    }
                }
                if (canPlace) goodPositions++;
            }
            
            bonus += (goodPositions / 10) * 0.2; // Normalize and scale
        }
        
        // Bonus for keeping the center area relatively clear
        let centerOccupancy = 0;
        const centerStart = this.game.width * 0.3;
        const centerEnd = this.game.width * 0.7;
        
        for (const num of nextState.numbers) {
            if (num.x >= centerStart && num.x <= centerEnd) {
                centerOccupancy++;
            }
        }
        
        if (centerOccupancy <= 2) {
            bonus += 0.1;
        }
        
        return Math.min(bonus, 0.3);
    }
    
    // Calculate stability bonus for balanced configurations
    calculateStabilityBonus(state) {
        if (state.numbers.length < 2) return 0;
        
        let stability = 0;
        let totalVelocity = 0;
        let groundContact = 0;
        
        for (const num of state.numbers) {
            // Calculate total velocity (lower is more stable)
            totalVelocity += Math.sqrt(num.vx * num.vx + num.vy * num.vy);
            
            // Check ground contact
            if (num.y + num.radius >= this.game.height - 5) {
                groundContact++;
            }
        }
        
        // Reward low velocity (stable configuration)
        if (totalVelocity < 5) {
            stability += 0.5;
        } else if (totalVelocity < 10) {
            stability += 0.3;
        }
        
        // Reward ground contact
        const groundRatio = groundContact / state.numbers.length;
        stability += groundRatio * 0.3;
        
        return Math.min(stability, 1.0);
    }
    
    // Calculate combo bonus for quick successive merges
    calculateComboBonus(prevState, nextState) {
        let bonus = 0;
        
        // Check if merge happened
        if (nextState.score > prevState.score) {
            // Count merges in this step
            const scoreDiff = nextState.score - prevState.score;
            const mergeCount = Math.floor(Math.log2(scoreDiff)) + 1;
            
            // Bonus for multiple merges
            if (mergeCount > 1) {
                bonus += mergeCount * 0.2;
            }
        }
        
        return bonus;
    }
    
    // Update AI
    update() {
        try {
            const state = this.game.getState();
            
            // Error recovery for stuck AI
            if (this.actionTimer < -100) {
                console.warn(`AI ${this.id} - タイマーが異常値を検出、リセットします`);
                this.actionTimer = 0;
                this.currentAction = null;
            }
            
            if (this.game.isGameOver) {
                // Game ended, store final experience and reset
                if (this.lastState && this.lastAction !== null) {
                    const reward = this.calculateReward(this.lastState, state, true);
                    this.storeExperience(this.lastState, this.lastAction, reward, state, true);
                }
                
                this.gamesPlayed++;
                this.totalScore += state.score;
                if (state.score > this.highScore) {
                    this.highScore = state.score;
                }
                
                this.game.init();
                this.lastState = null;
                this.lastAction = null;
                this.currentAction = null;
                this.recentPositions = []; // Reset position tracking
                this.actionTimer = 0; // Reset timer
                return;
            }
            
            // Choose and execute action
            if (this.actionTimer <= 0) {
                try {
                    const action = this.chooseAction(state);
                    const position = this.actionToPosition(action);
                    
                    // Track recent positions for diversity
                    if (action !== 20) { // Not a wait action
                        this.recentPositions.push(action);
                        if (this.recentPositions.length > this.maxRecentPositions) {
                            this.recentPositions.shift();
                        }
                    }
                    
                    if (position !== null) {
                        // Drop action
                        this.game.setDropX(position);
                        this.game.dropNumber();
                    } else {
                        // Wait action - do nothing
                    }
                    
                    // Store experience from previous action
                    if (this.lastState && this.lastAction !== null) {
                        const reward = this.calculateReward(this.lastState, state, false);
                        this.storeExperience(this.lastState, this.lastAction, reward, state, false);
                    }
                    
                    this.lastState = { ...state };
                    this.lastAction = action;
                    this.currentAction = action;
                    // Faster action delays for high-speed training
                    const speedMultiplier = Math.min(this.game.speed || 1, 20);
                    this.actionTimer = Math.max(3, (this.minActionDelay + Math.random() * (this.maxActionDelay - this.minActionDelay)) / speedMultiplier);
                } catch (error) {
                    console.error(`AI ${this.id} - アクション実行エラー:`, error);
                    this.actionTimer = 10; // Faster retry at high speeds
                }
            }
            
            this.actionTimer--;
            
            // Train less frequently at high speeds
            if (Math.random() < Math.max(0.02, 0.1 / (this.game.speed || 1))) {
                try {
                    this.train();
                } catch (error) {
                    console.error(`AI ${this.id} - 学習エラー:`, error);
                }
            }
        } catch (error) {
            console.error(`AI ${this.id} - 更新エラー:`, error);
            // Reset AI state on critical error
            this.actionTimer = 10;
            this.currentAction = null;
        }
    }
    
    // Decay exploration rate
    decayEpsilon() {
        this.epsilon = Math.max(0.01, this.epsilon * 0.999);
    }
    
    // Get statistics
    getStats() {
        return {
            id: this.id,
            totalScore: this.totalScore,
            gamesPlayed: this.gamesPlayed,
            highScore: this.highScore,
            averageScore: this.gamesPlayed > 0 ? Math.round(this.totalScore / this.gamesPlayed) : 0,
            epsilon: this.epsilon,
            memorySize: this.memory.length,
            learningRate: this.learningRate
        };
    }
    
    // Get detailed learning log in Japanese
    getLearningLog() {
        const stats = this.getStats();
        const recentRewards = this.memory.slice(-10).map(exp => exp.reward);
        const avgRecentReward = recentRewards.length > 0 ? 
            (recentRewards.reduce((a, b) => a + b, 0) / recentRewards.length).toFixed(3) : 0;
        
        return {
            AI_ID: this.id,
            学習世代: this.gamesPlayed,
            総合スコア: stats.totalScore,
            平均スコア: stats.averageScore,
            最高スコア: stats.highScore,
            探索率: (stats.epsilon * 100).toFixed(2) + '%',
            記憶サイズ: stats.memorySize,
            学習率: stats.learningRate,
            最近の平均報酬: avgRecentReward,
            学習状況: this.getLearningStatus(),
            戦略的傾向: this.getStrategicTendencies(),
            改善点: this.getImprovementSuggestions(),
            学習した戦略: this.getLearnedStrategies()
        };
    }
    
    // Get learning status in Japanese
    getLearningStatus() {
        if (this.gamesPlayed < 10) {
            return "初期学習段階 - 基本的な動作を学習中";
        } else if (this.gamesPlayed < 50) {
            return "基礎学習段階 - 基本的な戦略を構築中";
        } else if (this.gamesPlayed < 200) {
            return "中級学習段階 - 複雑な戦略を学習中";
        } else if (this.epsilon > 0.05) {
            return "上級学習段階 - 最適化と探索のバランス調整中";
        } else {
            return "熟練段階 - 安定した高性能な戦略を確立";
        }
    }
    
    // Get strategic tendencies in Japanese
    getStrategicTendencies() {
        const tendencies = [];
        
        if (this.epsilon > 0.3) {
            tendencies.push("探索的 - 新しい戦略を積極的に試行");
        } else if (this.epsilon > 0.1) {
            tendencies.push("バランス型 - 探索と活用の均衡を重視");
        } else {
            tendencies.push("活用型 - 学習した最適戦略を重視");
        }
        
        if (this.memory.length < 100) {
            tendencies.push("経験不足 - より多くのゲーム経験が必要");
        } else if (this.memory.length < 500) {
            tendencies.push("経験構築中 - 戦略のパターンを蓄積中");
        } else {
            tendencies.push("経験豊富 - 多様な状況に対応可能");
        }
        
        const avgScore = this.gamesPlayed > 0 ? this.totalScore / this.gamesPlayed : 0;
        if (avgScore > 5000) {
            tendencies.push("高得点指向 - 効率的なマージ戦略");
        } else if (avgScore > 2000) {
            tendencies.push("安定志向 - 長期生存を重視");
        } else {
            tendencies.push("基礎学習中 - 基本戦略の確立が必要");
        }
        
        return tendencies;
    }
    
    // Get improvement suggestions in Japanese
    getImprovementSuggestions() {
        const suggestions = [];
        const stats = this.getStats();
        
        if (stats.gamesPlayed < 20) {
            suggestions.push("より多くのゲームプレイで経験を蓄積してください");
        }
        
        if (stats.epsilon > 0.5) {
            suggestions.push("探索率が高すぎます - より安定した戦略の学習を推奨");
        } else if (stats.epsilon < 0.02) {
            suggestions.push("探索率が低すぎます - 新しい戦略の発見が困難");
        }
        
        if (stats.memorySize < 50) {
            suggestions.push("記憶サイズが小さいです - より多くの経験が必要");
        }
        
        const avgScore = stats.averageScore;
        if (avgScore < 1000) {
            suggestions.push("基本的な配置戦略の改善が必要");
        } else if (avgScore < 3000) {
            suggestions.push("マージ戦略の最適化を推奨");
        } else if (avgScore < 6000) {
            suggestions.push("高度なコンボ戦略の学習を推奨");
        }
        
        if (suggestions.length === 0) {
            suggestions.push("学習は順調です - 現在の戦略を継続的に改善");
        }
        
        return suggestions;
    }
    
    // Get learned strategies in natural language format
    getLearnedStrategies() {
        const strategies = [];
        const bestExperiences = this.getBestExperiences(10);
        
        if (bestExperiences.length === 0) {
            return ["まだ戦略を学習していません"];
        }
        
        // Analyze position patterns
        const positionPatterns = this.analyzePositionPatterns(bestExperiences);
        strategies.push(...positionPatterns);
        
        // Analyze value placement patterns
        const valuePatterns = this.analyzeValuePatterns(bestExperiences);
        strategies.push(...valuePatterns);
        
        // Analyze timing patterns
        const timingPatterns = this.analyzeTimingPatterns(bestExperiences);
        strategies.push(...timingPatterns);
        
        return strategies.length > 0 ? strategies : ["基本的な配置戦略を学習中"];
    }
    
    // Analyze position patterns from experiences
    analyzePositionPatterns(experiences) {
        const patterns = [];
        const leftActions = experiences.filter(exp => exp.action >= 0 && exp.action <= 6).length;
        const centerActions = experiences.filter(exp => exp.action >= 7 && exp.action <= 12).length;
        const rightActions = experiences.filter(exp => exp.action >= 13 && exp.action <= 19).length;
        const total = leftActions + centerActions + rightActions;
        
        if (total === 0) return patterns;
        
        const leftRatio = leftActions / total;
        const centerRatio = centerActions / total;
        const rightRatio = rightActions / total;
        
        if (leftRatio > 0.5) {
            patterns.push("左側配置戦略を学習しました");
        } else if (rightRatio > 0.5) {
            patterns.push("右側配置戦略を学習しました");
        } else if (centerRatio > 0.5) {
            patterns.push("中央配置戦略を学習しました");
        } else {
            patterns.push("バランス配置戦略を学習しました");
        }
        
        return patterns;
    }
    
    // Analyze value placement patterns
    analyzeValuePatterns(experiences) {
        const patterns = [];
        const valueStrategies = {};
        
        experiences.forEach(exp => {
            if (exp.state && exp.state.length >= 17) {
                const nextValue = exp.state[16] * 11; // Denormalize next number
                const action = exp.action;
                
                if (!valueStrategies[nextValue]) {
                    valueStrategies[nextValue] = [];
                }
                valueStrategies[nextValue].push(action);
            }
        });
        
        for (const [value, actions] of Object.entries(valueStrategies)) {
            if (actions.length < 3) continue;
            
            const avgAction = actions.reduce((a, b) => a + b, 0) / actions.length;
            let position = "中央";
            
            if (avgAction <= 6) {
                position = "左側";
            } else if (avgAction >= 13) {
                position = "右側";
            }
            
            patterns.push(`${value}配置時${position}戦略を学習しました`);
        }
        
        return patterns;
    }
    
    // Analyze timing patterns
    analyzeTimingPatterns(experiences) {
        const patterns = [];
        const waitActions = experiences.filter(exp => exp.action === 20).length;
        const totalActions = experiences.length;
        
        if (totalActions === 0) return patterns;
        
        const waitRatio = waitActions / totalActions;
        
        if (waitRatio > 0.3) {
            patterns.push("待機戦略を学習しました");
        } else if (waitRatio < 0.1) {
            patterns.push("即時配置戦略を学習しました");
        } else {
            patterns.push("適時待機戦略を学習しました");
        }
        
        return patterns;
    }
    
    // Save AI state
    saveState() {
        return {
            weights1: this.weights1,
            weights2: this.weights2,
            bias1: this.bias1,
            bias2: this.bias2,
            epsilon: this.epsilon,
            stats: this.getStats()
        };
    }
    
    // Share knowledge with other AI players
    shareKnowledge(otherAI) {
        if (!otherAI || otherAI.id === this.id) return;
        
        // Share best experiences
        const myBestExperiences = this.getBestExperiences(20);
        const otherBestExperiences = otherAI.getBestExperiences(20);
        
        // Exchange experiences
        for (const exp of otherBestExperiences) {
            if (exp.reward > 0) {
                this.memory.push(exp);
            }
        }
        
        for (const exp of myBestExperiences) {
            if (exp.reward > 0) {
                otherAI.memory.push(exp);
            }
        }
        
        // Limit memory size
        if (this.memory.length > this.maxMemorySize) {
            this.memory.splice(0, this.memory.length - this.maxMemorySize);
        }
        if (otherAI.memory.length > otherAI.maxMemorySize) {
            otherAI.memory.splice(0, otherAI.memory.length - otherAI.maxMemorySize);
        }
        
        // Partial weight sharing for similar performers
        const myAvgScore = this.gamesPlayed > 0 ? this.totalScore / this.gamesPlayed : 0;
        const otherAvgScore = otherAI.gamesPlayed > 0 ? otherAI.totalScore / otherAI.gamesPlayed : 0;
        
        if (Math.abs(myAvgScore - otherAvgScore) < 2000) {
            this.shareWeights(otherAI, 0.05); // Share 5% of weights
        }
    }
    
    // Get best experiences from memory
    getBestExperiences(count) {
        return this.memory
            .filter(exp => exp.reward > 0)
            .sort((a, b) => b.reward - a.reward)
            .slice(0, count);
    }
    
    // Share weights with another AI
    shareWeights(otherAI, ratio) {
        // Share hidden layer weights
        for (let i = 0; i < this.weights1.length; i++) {
            for (let j = 0; j < this.weights1[i].length; j++) {
                const temp = this.weights1[i][j];
                this.weights1[i][j] = temp * (1 - ratio) + otherAI.weights1[i][j] * ratio;
                otherAI.weights1[i][j] = otherAI.weights1[i][j] * (1 - ratio) + temp * ratio;
            }
        }
        
        // Share output layer weights
        for (let i = 0; i < this.weights2.length; i++) {
            for (let j = 0; j < this.weights2[i].length; j++) {
                const temp = this.weights2[i][j];
                this.weights2[i][j] = temp * (1 - ratio) + otherAI.weights2[i][j] * ratio;
                otherAI.weights2[i][j] = otherAI.weights2[i][j] * (1 - ratio) + temp * ratio;
            }
        }
    }
    
    // Load AI state
    loadState(state) {
        this.weights1 = state.weights1;
        this.weights2 = state.weights2;
        this.bias1 = state.bias1;
        this.bias2 = state.bias2;
        this.epsilon = state.epsilon;
        
        if (state.stats) {
            this.totalScore = state.stats.totalScore;
            this.gamesPlayed = state.stats.gamesPlayed;
            this.highScore = state.stats.highScore;
        }
    }
}
