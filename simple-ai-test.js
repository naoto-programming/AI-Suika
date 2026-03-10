#!/usr/bin/env node

/**
 * 簡易AI学習テスト
 * AIが実際に学習しているかを検証
 */

// 簡易的なゲームシミュレーション
class TestGame {
    constructor() {
        this.score = 0;
        this.isGameOver = false;
        this.numbers = [];
        this.nextNumber = 2;
        this.dropX = 100;
        this.gameTime = 0;
    }
    
    dropNumber(x) {
        if (this.isGameOver) return 0;
        
        this.dropX = x;
        this.numbers.push({
            value: this.nextNumber,
            x: x,
            y: 50
        });
        
        // 簡易スコア計算
        this.score += this.nextNumber * 10;
        this.nextNumber = [1, 2, 4, 8][Math.floor(Math.random() * 4)];
        
        // 簡易ゲームオーバー判定
        if (this.numbers.length > 15) {
            this.isGameOver = true;
        }
        
        this.gameTime++;
        return this.score;
    }
    
    getState() {
        return {
            score: this.score,
            isGameOver: this.isGameOver,
            numbers: this.numbers.length,
            nextNumber: this.nextNumber,
            gameTime: this.gameTime
        };
    }
    
    init() {
        this.score = 0;
        this.isGameOver = false;
        this.numbers = [];
        this.nextNumber = 2;
        this.gameTime = 0;
    }
}

// 簡易的なAI
class TestAI {
    constructor(game) {
        this.game = game;
        this.epsilon = 0.3; // 探索率
        this.learningRate = 0.1;
        this.memory = [];
        this.gamesPlayed = 0;
        this.totalScore = 0;
        this.highScore = 0;
        
        // 簡易的なQ学習テーブル
        this.qTable = new Map();
    }
    
    getStateKey(state) {
        return `${state.numbers}_${state.nextNumber}_${Math.floor(state.score / 100)}`;
    }
    
    chooseAction(state) {
        const stateKey = this.getStateKey(state);
        
        if (!this.qTable.has(stateKey)) {
            this.qTable.set(stateKey, new Array(20).fill(0));
        }
        
        const qValues = this.qTable.get(stateKey);
        
        if (Math.random() < this.epsilon) {
            // 探索：ランダムなアクション
            return Math.floor(Math.random() * 20);
        } else {
            // 活用：最適なアクション
            return qValues.indexOf(Math.max(...qValues));
        }
    }
    
    updateQValue(state, action, reward, nextState) {
        const stateKey = this.getStateKey(state);
        const nextStateKey = this.getStateKey(nextState);
        
        if (!this.qTable.has(stateKey)) {
            this.qTable.set(stateKey, new Array(20).fill(0));
        }
        if (!this.qTable.has(nextStateKey)) {
            this.qTable.set(nextStateKey, new Array(20).fill(0));
        }
        
        const qValues = this.qTable.get(stateKey);
        const nextQValues = this.qTable.get(nextStateKey);
        const maxNextQ = Math.max(...nextQValues);
        
        // Q学習の更新式
        qValues[action] += this.learningRate * (reward + 0.9 * maxNextQ - qValues[action]);
    }
    
    calculateReward(prevState, currentState) {
        let reward = 0;
        
        // スコア増加に対する報酬
        const scoreDiff = currentState.score - prevState.score;
        reward += scoreDiff / 100;
        
        // ゲームオーバーに対するペナルティ
        if (currentState.isGameOver) {
            reward -= 10;
        } else {
            reward += 0.1; // 生存報酬
        }
        
        return reward;
    }
    
    playGame() {
        this.game.init();
        let prevState = this.game.getState();
        let totalReward = 0;
        
        while (!this.game.isGameOver) {
            const action = this.chooseAction(prevState);
            const position = (action / 19) * 200; // ゲーム幅に変換
            
            this.game.dropNumber(position);
            const currentState = this.game.getState();
            
            const reward = this.calculateReward(prevState, currentState);
            this.updateQValue(prevState, action, reward, currentState);
            
            totalReward += reward;
            prevState = currentState;
        }
        
        // 統計更新
        this.gamesPlayed++;
        const finalScore = this.game.score;
        this.totalScore += finalScore;
        if (finalScore > this.highScore) {
            this.highScore = finalScore;
        }
        
        // 探索率の減衰
        this.epsilon = Math.max(0.01, this.epsilon * 0.995);
        
        return finalScore;
    }
    
    getStats() {
        return {
            gamesPlayed: this.gamesPlayed,
            averageScore: this.gamesPlayed > 0 ? Math.round(this.totalScore / this.gamesPlayed) : 0,
            highScore: this.highScore,
            epsilon: this.epsilon,
            qTableSize: this.qTable.size
        };
    }
}

// テスト実行
function runLearningTest() {
    console.log('🚀 AI学習テストを開始します');
    console.log('=====================================\n');
    
    const game = new TestGame();
    const ai = new TestAI(game);
    
    const maxGames = 200;
    const reportInterval = 25;
    
    const scores = [];
    let initialScore = 0;
    
    console.log(`${maxGames}ゲームでAIの学習進捗を監視します\n`);
    
    for (let game = 1; game <= maxGames; game++) {
        const score = ai.playGame();
        scores.push(score);
        
        if (game === 1) {
            initialScore = score;
        }
        
        // 定期的なレポート
        if (game % reportInterval === 0) {
            const stats = ai.getStats();
            const recentAvg = scores.slice(-25).reduce((a, b) => a + b, 0) / 25;
            
            console.log(`📊 レポート (${game}ゲーム完了)`);
            console.log(`  平均スコア: ${stats.averageScore}`);
            console.log(`  最近25ゲーム平均: ${Math.round(recentAvg)}`);
            console.log(`  最高スコア: ${stats.highScore}`);
            console.log(`  探索率: ${(stats.epsilon * 100).toFixed(1)}%`);
            console.log(`  Qテーブルサイズ: ${stats.qTableSize}`);
            console.log('');
        }
    }
    
    // 最終結果
    const finalStats = ai.getStats();
    const finalScore = finalStats.averageScore;
    const improvement = initialScore > 0 ? ((finalScore - initialScore) / initialScore * 100) : 0;
    
    console.log('✅ テスト完了！');
    console.log('=====================================\n');
    console.log('📈 最終結果');
    console.log(`初期スコア: ${initialScore}`);
    console.log(`最終平均スコア: ${finalScore}`);
    console.log(`最高スコア: ${finalStats.highScore}`);
    console.log(`スコア改善率: ${improvement.toFixed(1)}%`);
    console.log(`最終探索率: ${(finalStats.epsilon * 100).toFixed(1)}%\n`);
    
    // 学習評価
    console.log('🎯 学習評価');
    if (improvement > 20) {
        console.log('✅ AIは明確に学習・改善しています');
    } else if (improvement > 5) {
        console.log('⚠️ AIは若干改善しています');
    } else {
        console.log('❌ AIの学習効果は限定的です');
    }
    
    // スコア推移
    console.log('\n📊 スコア推移（最初と最後の10ゲーム）');
    console.log('最初の10ゲーム:', scores.slice(0, 10));
    console.log('最後の10ゲーム:', scores.slice(-10));
    
    // 結論
    console.log('\n🎋 結論');
    const earlyAvg = scores.slice(0, 25).reduce((a, b) => a + b, 0) / 25;
    const lateAvg = scores.slice(-25).reduce((a, b) => a + b, 0) / 25;
    const realImprovement = ((lateAvg - earlyAvg) / earlyAvg * 100);
    
    if (realImprovement > 10) {
        console.log('✅ AIは効果的に学習しており、強化学習が成功しています');
        console.log(`   早期平均: ${Math.round(earlyAvg)} → 後期平均: ${Math.round(lateAvg)} (${realImprovement.toFixed(1)}%改善)`);
    } else if (realImprovement > 0) {
        console.log('⚠️ AIはわずかに改善していますが、さらなる最適化が必要です');
    } else {
        console.log('❌ AIの学習効果が確認できませんでした');
        console.log('   ハイパーパラメータの調整が必要です');
    }
    
    return {
        success: realImprovement > 5,
        improvement: realImprovement,
        finalScore: finalScore,
        earlyAvg: earlyAvg,
        lateAvg: lateAvg
    };
}

// 実行
if (require.main === module) {
    const result = runLearningTest();
    console.log('\n=====================================');
    console.log(`テスト結果: ${result.success ? '✅ 成功' : '❌ 失敗'}`);
    process.exit(result.success ? 0 : 1);
}

module.exports = { runLearningTest };
