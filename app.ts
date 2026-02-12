import { env } from './env.js';

interface ICard {
    id: number;
    value: string;
    flipped: boolean;
    matched: boolean;
}

type Difficulty = 'easy' | 'medium' | 'hard';
type Theme = 'animals' | 'nature' | 'food' | 'technology' | 'travel' | 'sports';

interface GameConfig {
    difficulty: Difficulty;
    theme: Theme;
    pairCount: number;
    gridSize: number;
}

const UNSPLASH_ACCESS_KEY = env.ACCESS_KEY;

const DIFFICULTY_CONFIG: Record<Difficulty, { pairCount: number; gridSize: number }> = {
    easy: { pairCount: 8, gridSize: 4 },
    medium: { pairCount: 18, gridSize: 6 },
    hard: { pairCount: 32, gridSize: 8 }
};

async function prepareGameImages(theme: Theme, count: number): Promise<string[]> {
    try {
        const response = await fetch(
            `https://api.unsplash.com/photos/random?count=${count}&query=${theme}`,
            {
                headers: {
                    Authorization: `Client-ID ${UNSPLASH_ACCESS_KEY}`
                }
            }
        );

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const photos = await response.json();
        const imageUrls = photos.map((photo: any) => photo.urls.small);

        return imageUrls;
    } catch (error) {
        console.error('Error fetching images from Unsplash:', error);
        return [];
    }
}

class GameSetup {
    private selectedDifficulty: Difficulty | null = null;
    private selectedTheme: Theme | null = null;

    constructor() {
        this.initializeSetupScreen();
    }

    private initializeSetupScreen(): void {
        const difficultyButtons = document.querySelectorAll('.difficulty-options .option-btn');
        const themeButtons = document.querySelectorAll('.theme-options .option-btn');
        const startButton = document.getElementById('start-game-btn') as HTMLButtonElement;

        difficultyButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                difficultyButtons.forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                this.selectedDifficulty = btn.getAttribute('data-difficulty') as Difficulty;
                this.updateStartButton(startButton);
            });
        });

        themeButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                themeButtons.forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                this.selectedTheme = btn.getAttribute('data-theme') as Theme;
                this.updateStartButton(startButton);
            });
        });

        startButton.addEventListener('click', () => {
            if (this.selectedDifficulty && this.selectedTheme) {
                this.startGame();
            }
        });
    }

    private updateStartButton(button: HTMLButtonElement): void {
        if (this.selectedDifficulty && this.selectedTheme) {
            button.disabled = false;
        }
    }

    private startGame(): void {
        if (!this.selectedDifficulty || !this.selectedTheme) return;

        const config: GameConfig = {
            difficulty: this.selectedDifficulty,
            theme: this.selectedTheme,
            ...DIFFICULTY_CONFIG[this.selectedDifficulty]
        };

        // Hide setup screen and show game screen
        const setupScreen = document.getElementById('setup-screen');
        const gameScreen = document.getElementById('game-screen');
        
        if (setupScreen && gameScreen) {
            setupScreen.style.display = 'none';
            gameScreen.style.display = 'block';
        }

        // Start the game
        const game = new MemoryGame(config);
        game.start();
    }
}

class MemoryGame {
    private cards: ICard[] = [];
    private bestScore: number = 0;
    private currentScore: number = 0;
    private state: number = 0;
    private firstCard: ICard | null = null;
    private secondCard: ICard | null = null;
    private lockBoard: boolean = false;
    private config: GameConfig;
    
    // Timer properties
    private startTime: number = 0;
    private elapsedTime: number = 0;
    private timerAnimationFrame: number | null = null;
    private matchCount: number = 0;
    private lastDisplayedTime: number = -1;

    constructor(config: GameConfig) {
        this.config = config;
        const savedBestScore = localStorage.getItem(`memoryGameBestScore_${config.difficulty}`);
        if (savedBestScore) {
            this.bestScore = parseInt(savedBestScore, 10);
        }

        this.initializeBackButton();
    }

    private initializeBackButton(): void {
        const backButton = document.getElementById('back-to-menu-btn');
        if (backButton) {
            backButton.addEventListener('click', () => {
                this.stopTimer();
                
                const setupScreen = document.getElementById('setup-screen');
                const gameScreen = document.getElementById('game-screen');
                
                if (setupScreen && gameScreen) {
                    gameScreen.style.display = 'none';
                    setupScreen.style.display = 'block';
                }
                
                // Re-initialize setup
                new GameSetup();
            });
        }
    }

    async start(): Promise<void> {
        // Stop any existing timer first and reset display immediately
        this.stopTimer();
        this.elapsedTime = 0;
        this.updateTimerDisplay();
        
        const images = await prepareGameImages(this.config.theme, this.config.pairCount);
        this.initializeCards(images);
        this.shuffleCards();
        this.renderCards();
        this.renderScores();
        this.startTimer();
        console.log('Game started with cards:', this.cards);
    }

    private startTimer(): void {
        this.stopTimer();
        this.startTime = Date.now();
        this.elapsedTime = 0;
        this.matchCount = 0;
        this.lastDisplayedTime = 0;
        
        const updateTimer = () => {
            const newElapsedTime = Math.floor((Date.now() - this.startTime) / 1000);
            
            if (newElapsedTime !== this.lastDisplayedTime) {
                this.elapsedTime = newElapsedTime;
                this.lastDisplayedTime = newElapsedTime;
                this.updateTimerDisplay();
            }
            
            this.timerAnimationFrame = requestAnimationFrame(updateTimer);
        };
        
        this.timerAnimationFrame = requestAnimationFrame(updateTimer);
    }

    private stopTimer(): void {
        if (this.timerAnimationFrame !== null) {
            cancelAnimationFrame(this.timerAnimationFrame);
            this.timerAnimationFrame = null;
        }
        this.lastDisplayedTime = -1;
    }

    private updateTimerDisplay(): void {
        const timerEl = document.getElementById('timer');
        if (timerEl) {
            const minutes = Math.floor(this.elapsedTime / 60);
            const seconds = this.elapsedTime % 60;
            timerEl.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
        }
    }

    private calculateMatchScore(): number {
        // Base score depends on difficulty
        const baseScores = { easy: 100, medium: 150, hard: 200 };
        const baseScore = baseScores[this.config.difficulty];
        
        // Points decrease over time: score = baseScore * (1 - elapsedTime / maxTime)
        // For each difficulty, we expect different completion times
        const expectedTimes = { easy: 120, medium: 240, hard: 360 }; // in seconds
        const maxTime = expectedTimes[this.config.difficulty];
        
        // Calculate time penalty (0 to 1, where 1 means no penalty)
        const timeFactor = Math.max(0, 1 - (this.elapsedTime / maxTime));
        
        // Position bonus: earlier matches get more points
        const positionBonus = (this.config.pairCount - this.matchCount) / this.config.pairCount;
        
        // Final score: base * timeFactor * (0.5 + 0.5 * positionBonus)
        // The 0.5 ensures you always get at least half points
        const score = Math.floor(baseScore * timeFactor * (0.5 + 0.5 * positionBonus));
        
        return Math.max(10, score); // Minimum 10 points per match
    }

    private initializeCards(images: string[]): void {
        this.cards = [];
        for (let i = 0; i < this.config.pairCount; i++) {
            this.cards.push({
                id: i * 2,
                value: images[i] ?? '',
                flipped: false,
                matched: false
            });

            this.cards.push({
                id: i * 2 + 1,
                value: images[i] ?? '',
                flipped: false,
                matched: false
            });
        }
    }

    private shuffleCards(): void {
        for (let i = this.cards.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const temp = this.cards[i];
            if (temp && this.cards[j]) {
                this.cards[i] = this.cards[j]!;
                this.cards[j] = temp;
            }
        }
    }

    private handleCardSelection(cardId: number): void {
        const card = this.cards.find(c => c.id === cardId);
        
        if (!card || card.matched || this.lockBoard) {
            return;
        }

        if (card.flipped) {
            card.flipped = false;
            this.updateCardDisplay(card);
            this.resetSelection();
            this.state = 0;
            return;
        }

        card.flipped = true;
        this.updateCardDisplay(card);

        if (this.state === 0) {
            this.firstCard = card;
            this.state = 1;
        } else if (this.state === 1) {
            this.secondCard = card;
            this.state = 0;
            this.lockBoard = true;
            this.checkForMatch();
        }
    }

    private checkForMatch(): void {
        if (!this.firstCard || !this.secondCard) return;

        const isMatch = this.firstCard.value === this.secondCard.value;

        if (isMatch) {
            this.firstCard.matched = true;
            this.secondCard.matched = true;
            this.matchCount++;
            
            const matchScore = this.calculateMatchScore();
            this.currentScore += matchScore;
            
            this.updateScore();
            this.resetSelection();
            this.checkWinCondition();
        } else {
            setTimeout(() => {
                if (this.firstCard && this.secondCard) {
                    this.firstCard.flipped = false;
                    this.secondCard.flipped = false;
                    this.updateCardDisplay(this.firstCard);
                    this.updateCardDisplay(this.secondCard);
                }
                this.resetSelection();
            }, 1000);
        }
    }

    private resetSelection(): void {
        this.firstCard = null;
        this.secondCard = null;
        this.lockBoard = false;
    }

    private updateScore(): void {
        if (this.currentScore > this.bestScore) {
            this.bestScore = this.currentScore;
            localStorage.setItem(
                `memoryGameBestScore_${this.config.difficulty}`, 
                this.bestScore.toString()
            );
        }
        this.renderScores();
    }

    private checkWinCondition(): void {
        const allMatched = this.cards.every(card => card.matched);
        
        if (allMatched) {
            this.stopTimer();
            
            setTimeout(() => {
                const minutes = Math.floor(this.elapsedTime / 60);
                const seconds = this.elapsedTime % 60;
                const timeStr = `${minutes}:${seconds.toString().padStart(2, '0')}`;
                
                alert(`You Win!\nTime: ${timeStr}\nScore: ${this.currentScore}\nCongratulations!`);
                this.resetGame();
            }, 500);
        }
    }

    private resetGame(): void {
        this.currentScore = 0;
        this.state = 0;
        this.firstCard = null;
        this.secondCard = null;
        this.lockBoard = false;
        this.matchCount = 0;
        this.start();
    }

    private renderCards(): void {
        const gameBoard = document.getElementById('game-board');
        if (!gameBoard) return;

        gameBoard.innerHTML = '';
        gameBoard.className = `game-board ${this.config.difficulty}`;

        this.cards.forEach(card => {
            const cardElement = document.createElement('div');
            cardElement.className = 'card';
            cardElement.dataset.cardId = card.id.toString();

            const cardInner = document.createElement('div');
            cardInner.className = 'card-inner';

            const cardFront = document.createElement('div');
            cardFront.className = 'card-front';
            cardFront.textContent = '?';

            const cardBack = document.createElement('div');
            cardBack.className = 'card-back';
            const img = document.createElement('img');
            img.src = card.value;
            img.alt = 'Card image';
            cardBack.appendChild(img);

            cardInner.appendChild(cardFront);
            cardInner.appendChild(cardBack);
            cardElement.appendChild(cardInner);

            cardElement.addEventListener('click', () => {
                this.handleCardSelection(card.id);
            });

            gameBoard.appendChild(cardElement);
        });
    }

    private updateCardDisplay(card: ICard): void {
        const cardElement = document.querySelector(`[data-card-id="${card.id}"]`);
        if (!cardElement) return;

        if (card.flipped || card.matched) {
            cardElement.classList.add('flipped');
        } else {
            cardElement.classList.remove('flipped');
        }

        if (card.matched) {
            cardElement.classList.add('matched');
        }
    }

    private renderScores(): void {
        const currentScoreEl = document.getElementById('current-score');
        const bestScoreEl = document.getElementById('best-score');

        if (currentScoreEl) {
            currentScoreEl.textContent = this.currentScore.toString();
        }

        if (bestScoreEl) {
            bestScoreEl.textContent = this.bestScore.toString();
        }
    }
}

// Initialize setup screen
new GameSetup();
