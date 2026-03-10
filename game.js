class Game {
    constructor(canvas, isManual = false) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.width = 200;
        this.height = 400;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        
        this.isManual = isManual;
        this.isGameOver = false;
        this.gameOverTimer = 0;
        this.score = 0;
        this.nextNumber = this.getRandomNumber();
        this.dropX = this.width / 2;
        this.canDrop = true;
        
        // New game mechanics
        this.comboCount = 0;
        this.lastMergeTime = 0;
        this.perfectPlacementBonus = 0;
        this.consecutiveDrops = 0;
        this.lastDropPosition = null;
        this.gameTime = 0;
        this.highValueBonus = 0;
        
        // Optimized physics for high-speed performance
        this.gravity = 0.5;
        this.friction = 0.998; // Slightly higher for stability
        this.bounce = 0.25; // Reduced bounce for less erratic movement
        this.maxVelocity = 15; // Velocity cap for performance
        
        this.numbers = [];
        this.particles = [];
        
        this.colors = {
            1: '#FF6B6B',
            2: '#4ECDC4',
            4: '#45B7D1',
            8: '#96CEB4',
            16: '#FFEAA7',
            32: '#DDA0DD',
            64: '#98D8C8',
            128: '#F7DC6F',
            256: '#BB8FCE',
            512: '#85C1E2',
            1024: '#F8B739',
            2048: '#FF6F61'
        };
        
        this.init();
    }
    
    init() {
        this.numbers = [];
        this.score = 0;
        this.isGameOver = false;
        this.gameOverTimer = 0;
        this.canDrop = true;
        this.nextNumber = this.getRandomNumber();
        this.particles = [];
        
        // Reset new mechanics
        this.comboCount = 0;
        this.lastMergeTime = 0;
        this.perfectPlacementBonus = 0;
        this.consecutiveDrops = 0;
        this.lastDropPosition = null;
        this.gameTime = 0;
        this.highValueBonus = 0;
    }
    
    getRandomNumber() {
        const numbers = [1, 2, 4, 8, 16];
        return numbers[Math.floor(Math.random() * numbers.length)];
    }
    
    getNumberRadius(value) {
        return Math.min(20 + Math.log2(value) * 4, 50); // Increased base size and scaling
    }
    
    dropNumber() {
        if (!this.canDrop || this.isGameOver) return;
        
        const radius = this.getNumberRadius(this.nextNumber);
        
        // Check if drop position is valid (not overlapping with existing balls)
        let dropX = this.dropX;
        let attempts = 0;
        const maxAttempts = 10;
        
        while (attempts < maxAttempts) {
            let canDrop = true;
            
            // Check collision with existing numbers at spawn position
            for (const num of this.numbers) {
                const dx = dropX - num.x;
                const dy = (radius + 5) - num.y; // Spawn position
                const distance = Math.sqrt(dx * dx + dy * dy);
                const minDistance = radius + num.radius + 2; // Small buffer
                
                if (distance < minDistance) {
                    canDrop = false;
                    // Try to adjust position
                    if (attempts < maxAttempts / 2) {
                        // Try moving left or right
                        dropX += (Math.random() - 0.5) * 20;
                        dropX = Math.max(radius, Math.min(this.width - radius, dropX));
                    }
                    break;
                }
            }
            
            if (canDrop) break;
            attempts++;
        }
        
        const number = {
            x: dropX,
            y: radius + 5,
            vx: 0,
            vy: 0,
            value: this.nextNumber,
            radius: radius,
            isDropping: true
        };
        
        this.numbers.push(number);
        
        // Track drop mechanics
        this.consecutiveDrops++;
        if (this.lastDropPosition !== null) {
            const distance = Math.abs(dropX - this.lastDropPosition);
            // Bonus for varied positioning
            if (distance > 30) {
                this.perfectPlacementBonus += 5;
            }
        }
        this.lastDropPosition = dropX;
        
        this.nextNumber = this.getRandomNumber();
        this.canDrop = false;
        
        setTimeout(() => {
            this.canDrop = true;
        }, 500);
    }
    
    update() {
        if (this.isGameOver) return;
        
        // Update game time
        this.gameTime++;
        
        // Update numbers
        for (let i = this.numbers.length - 1; i >= 0; i--) {
            const num = this.numbers[i];
            
            // Apply gravity
            num.vy += this.gravity;
            
            // Apply friction
            num.vx *= this.friction;
            num.vy *= this.friction;
            
            // Velocity capping for performance and stability
            num.vx = Math.max(-this.maxVelocity, Math.min(this.maxVelocity, num.vx));
            num.vy = Math.max(-this.maxVelocity, Math.min(this.maxVelocity, num.vy));
            
            // Update position
            num.x += num.vx;
            num.y += num.vy;
            
            // Wall collisions with stronger constraints
            if (num.x - num.radius < 0) {
                num.x = num.radius;
                num.vx = Math.abs(num.vx) * this.bounce; // Ensure positive velocity
            }
            if (num.x + num.radius > this.width) {
                num.x = this.width - num.radius;
                num.vx = -Math.abs(num.vx) * this.bounce; // Ensure negative velocity
            }
            if (num.y + num.radius > this.height) {
                num.y = this.height - num.radius;
                num.vy = -Math.abs(num.vy) * this.bounce; // Ensure upward velocity
                
                if (num.isDropping && Math.abs(num.vy) < 0.1) {
                    num.isDropping = false;
                }
            }
            
            // Ensure balls don't get buried at the bottom
            if (num.y + num.radius > this.height - 2) {
                num.y = this.height - num.radius;
                num.vy = 0;
                num.vx *= 0.9; // Additional friction at bottom
            }
            
            // Check game over condition - more lenient detection
            let hasBorderViolation = false;
            let violationCount = 0;
            
            for (const checkNum of this.numbers) {
                // Skip game over check for recently dropped numbers (grace period)
                if (checkNum.isDropping) {
                    continue;
                }
                
                // Check if any number is above the danger line and not moving
                if (checkNum.y - checkNum.radius < 40 && 
                    Math.abs(checkNum.vy) < 0.2 && 
                    Math.abs(checkNum.vx) < 0.2) {
                    hasBorderViolation = true;
                    violationCount++;
                }
                
                // Additional check: if any number is significantly above the line
                if (checkNum.y - checkNum.radius < 20) {
                    hasBorderViolation = true;
                    violationCount += 1; // Reduced penalty
                }
            }
            
            if (hasBorderViolation) {
                this.gameOverTimer += violationCount * 0.5; // Slower accumulation
                if (this.gameOverTimer > 60) { // Longer grace period (1 second at 60fps)
                    this.isGameOver = true;
                }
            } else {
                this.gameOverTimer = Math.max(0, this.gameOverTimer - 0.5); // Faster recovery
            }
        }
        
        // Optimized collision detection with spatial partitioning for large numbers
        if (this.numbers.length > 20) {
            this.checkCollisionsOptimized();
        } else {
            this.checkCollisions();
        }
        
        // Update particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const particle = this.particles[i];
            particle.x += particle.vx;
            particle.y += particle.vy;
            particle.vy += 0.2;
            particle.life -= 0.02;
            
            if (particle.life <= 0) {
                this.particles.splice(i, 1);
            }
        }
    }
    
    checkCollision(num1, num2) {
        const dx = num2.x - num1.x;
        const dy = num2.y - num1.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const minDistance = num1.radius + num2.radius;
        
        if (distance < minDistance) {
            // Same value numbers merge
            if (num1.value === num2.value && num1.value < 2048) {
                this.mergeNumbers(num1, num2);
                return;
            }
            
            // Physics collision - handle edge case where distance is 0
            const actualDistance = Math.max(distance, 0.01); // Prevent division by zero
            const overlap = minDistance - actualDistance;
            
            // Stronger separation to prevent overlapping
            const separationForce = Math.min(overlap * 1.5, minDistance * 0.8); // Increased separation force
            const separationX = (dx / actualDistance) * separationForce;
            const separationY = (dy / actualDistance) * separationForce;
            
            num1.x -= separationX;
            num1.y -= separationY;
            num2.x += separationX;
            num2.y += separationY;
            
            // Ensure balls stay within bounds after separation
            num1.x = Math.max(num1.radius, Math.min(this.width - num1.radius, num1.x));
            num1.y = Math.max(num1.radius, Math.min(this.height - num1.radius, num1.y));
            num2.x = Math.max(num2.radius, Math.min(this.width - num2.radius, num2.x));
            num2.y = Math.max(num2.radius, Math.min(this.height - num2.radius, num2.y));
            
            // Additional separation if balls are still overlapping after bounds check
            const finalDistance = Math.sqrt(Math.pow(num2.x - num1.x, 2) + Math.pow(num2.y - num1.y, 2));
            if (finalDistance < minDistance) {
                const extraOverlap = minDistance - finalDistance;
                const extraSeparation = extraOverlap * 0.6;
                const extraX = (dx / actualDistance) * extraSeparation;
                const extraY = (dy / actualDistance) * extraSeparation;
                
                num1.x -= extraX;
                num1.y -= extraY;
                num2.x += extraX;
                num2.y += extraY;
            }
            
            // Improved collision response with better separation
            const relativeVelocityX = num2.vx - num1.vx;
            const relativeVelocityY = num2.vy - num1.vy;
            const velocityAlongCollision = (relativeVelocityX * dx + relativeVelocityY * dy) / actualDistance;
            
            // Don't resolve if velocities are separating
            if (velocityAlongCollision > 0) return;
            
            // Calculate impulse with stronger response
            const restitution = this.bounce;
            const impulse = 2 * velocityAlongCollision / (1/num1.radius + 1/num2.radius);
            const impulseX = impulse * dx / actualDistance * restitution * 1.2; // Optimized impulse
            const impulseY = impulse * dy / actualDistance * restitution * 1.2;
            
            // Apply impulse to create more decisive collision
            num1.vx += impulseX / num1.radius;
            num1.vy += impulseY / num1.radius;
            num2.vx -= impulseX / num2.radius;
            num2.vy -= impulseY / num2.radius;
        }
    }
    
    // Optimized collision detection using spatial partitioning
    checkCollisionsOptimized() {
        const cellSize = 50; // Grid cell size for spatial partitioning
        const grid = new Map();
        
        // Partition numbers into grid cells
        for (const num of this.numbers) {
            const cellX = Math.floor(num.x / cellSize);
            const cellY = Math.floor(num.y / cellSize);
            const key = `${cellX},${cellY}`;
            
            if (!grid.has(key)) {
                grid.set(key, []);
            }
            grid.get(key).push(num);
        }
        
        // Check collisions within and between adjacent cells
        for (const [key, cellNumbers] of grid) {
            const [cellX, cellY] = key.split(',').map(Number);
            
            // Check within cell
            for (let i = 0; i < cellNumbers.length; i++) {
                for (let j = i + 1; j < cellNumbers.length; j++) {
                    this.checkCollision(cellNumbers[i], cellNumbers[j]);
                }
            }
            
            // Check adjacent cells
            for (let dx = -1; dx <= 1; dx++) {
                for (let dy = -1; dy <= 1; dy++) {
                    if (dx === 0 && dy === 0) continue;
                    
                    const adjacentKey = `${cellX + dx},${cellY + dy}`;
                    const adjacentNumbers = grid.get(adjacentKey);
                    
                    if (adjacentNumbers) {
                        for (const num1 of cellNumbers) {
                            for (const num2 of adjacentNumbers) {
                                if (num1 !== num2) {
                                    this.checkCollision(num1, num2);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    
    // Standard collision detection for small numbers
    checkCollisions() {
        for (let i = 0; i < this.numbers.length; i++) {
            for (let j = i + 1; j < this.numbers.length; j++) {
                this.checkCollision(this.numbers[i], this.numbers[j]);
            }
        }
    }
    
    mergeNumbers(num1, num2) {
        const newValue = num1.value * 2;
        const newX = (num1.x + num2.x) / 2;
        const newY = (num1.y + num2.y) / 2;
        const newRadius = this.getNumberRadius(newValue);
        
        // Create merge particles
        for (let i = 0; i < 10; i++) {
            this.particles.push({
                x: newX,
                y: newY,
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4,
                radius: Math.random() * 3 + 1,
                color: this.colors[newValue] || '#666',
                life: 1
            });
        }
        
        // Update combo system
        const currentTime = this.gameTime;
        if (currentTime - this.lastMergeTime < 120) { // Within 2 seconds at 60fps
            this.comboCount++;
        } else {
            this.comboCount = 1;
        }
        this.lastMergeTime = currentTime;
        
        // High value bonus
        if (newValue >= 128) {
            this.highValueBonus += newValue / 10;
        }
        
        // Remove old numbers
        const index1 = this.numbers.indexOf(num1);
        const index2 = this.numbers.indexOf(num2);
        if (index1 > index2) {
            this.numbers.splice(index1, 1);
            this.numbers.splice(index2, 1);
        } else {
            this.numbers.splice(index2, 1);
            this.numbers.splice(index1, 1);
        }
        
        // Add new merged number
        this.numbers.push({
            x: newX,
            y: newY,
            vx: 0,
            vy: 0,
            value: newValue,
            radius: newRadius,
            isDropping: false
        });
        
        // Enhanced scoring system
        let baseScore = newValue * 2;
        
        // Combo multiplier
        const comboMultiplier = Math.min(this.comboCount, 5);
        baseScore *= (1 + comboMultiplier * 0.2);
        
        // Object count bonus
        const objectCount = this.numbers.length;
        if (objectCount <= 5) {
            baseScore += newValue * 3;
        } else if (objectCount <= 10) {
            baseScore += newValue * 2;
        } else if (objectCount <= 15) {
            baseScore += newValue;
        }
        
        // Speed bonus (quick consecutive drops)
        if (this.consecutiveDrops >= 3) {
            baseScore *= 1.2;
            this.consecutiveDrops = 0; // Reset after bonus
        }
        
        // Perfect placement bonus
        baseScore += this.perfectPlacementBonus;
        this.perfectPlacementBonus = 0; // Reset after applying
        
        this.score += Math.round(baseScore);
    }
    
    render() {
        // Clear canvas
        this.ctx.fillStyle = '#fafafa';
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Draw danger line
        this.ctx.strokeStyle = '#ff6b6b';
        this.ctx.lineWidth = 2;
        this.ctx.setLineDash([5, 5]);
        this.ctx.beginPath();
        this.ctx.moveTo(0, 50);
        this.ctx.lineTo(this.width, 50);
        this.ctx.stroke();
        this.ctx.setLineDash([]);
        
        // Draw next number preview
        if (this.canDrop && !this.isGameOver) {
            this.ctx.fillStyle = this.colors[this.nextNumber] || '#666';
            this.ctx.globalAlpha = 0.5;
            this.ctx.beginPath();
            this.ctx.arc(this.dropX, 30, this.getNumberRadius(this.nextNumber), 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.globalAlpha = 1;
            
            this.ctx.fillStyle = '#fff';
            this.ctx.font = 'bold 12px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(this.nextNumber, this.dropX, 30);
        }
        
        // Draw particles
        for (const particle of this.particles) {
            this.ctx.fillStyle = particle.color;
            this.ctx.globalAlpha = particle.life;
            this.ctx.beginPath();
            this.ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
            this.ctx.fill();
        }
        this.ctx.globalAlpha = 1;
        
        // Draw numbers
        for (const num of this.numbers) {
            // Draw circle
            this.ctx.fillStyle = this.colors[num.value] || '#666';
            this.ctx.beginPath();
            this.ctx.arc(num.x, num.y, num.radius, 0, Math.PI * 2);
            this.ctx.fill();
            
            // Draw border
            this.ctx.strokeStyle = '#333';
            this.ctx.lineWidth = 2;
            this.ctx.stroke();
            
            // Draw number
            this.ctx.fillStyle = '#fff';
            this.ctx.font = `bold ${Math.min(num.radius * 0.8, 20)}px Arial`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(num.value, num.x, num.y);
        }
        
        // Draw game over
        if (this.isGameOver) {
            this.ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            this.ctx.fillRect(0, 0, this.width, this.height);
            
            this.ctx.fillStyle = '#fff';
            this.ctx.font = 'bold 24px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText('GAME OVER', this.width / 2, this.height / 2 - 20);
            
            this.ctx.font = '16px Arial';
            this.ctx.fillText(`Score: ${this.score}`, this.width / 2, this.height / 2 + 10);
        }
    }
    
    setDropX(x) {
        this.dropX = Math.max(20, Math.min(this.width - 20, x));
    }
    
    getState() {
        // Return game state for AI
        return {
            numbers: this.numbers.map(n => ({
                x: n.x / this.width,
                y: n.y / this.height,
                value: n.value,
                radius: n.radius / this.width
            })),
            nextNumber: this.nextNumber,
            dropX: this.dropX / this.width,
            score: this.score,
            isGameOver: this.isGameOver,
            gameOverTimer: this.gameOverTimer,
            // New state information for AI
            comboCount: this.comboCount,
            gameTime: this.gameTime,
            objectCount: this.numbers.length,
            highValueBonus: this.highValueBonus,
            perfectPlacementBonus: this.perfectPlacementBonus
        };
    }
}
