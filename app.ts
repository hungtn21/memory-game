import { env } from './env.js';

interface ICard {
    id: number;
    value: string;
    flipped: boolean;
    matched: boolean;
}

const UNSPLASH_ACCESS_KEY = env.ACCESS_KEY;

async function prepareGameImages(): Promise<string[]> {
    try {
        const response = await fetch(
            `https://api.unsplash.com/photos/random?count=8&query=animals`,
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

class MemoryGame {
    private cards: ICard[] = [];
    private bestScore: number = 0;
    private currentScore: number = 0;
    private state: number = 0; // 0: waiting for first card, 1: waiting for second card
    private firstCard: ICard | null = null;
    private secondCard: ICard | null = null;
    private lockBoard: boolean = false; // Prevent clicking during card comparison

    constructor() {
        const savedBestScore = localStorage.getItem('memoryGameBestScore');
        if (savedBestScore) {
            this.bestScore = parseInt(savedBestScore, 10);
        }
    }

    async start(): Promise<void> {
        const images = await prepareGameImages();
        this.initializeCards(images);
        this.shuffleCards();
        this.renderCards();
        this.renderScores();
        console.log('Game started with cards:', this.cards);
    }

    private initializeCards(images: string[]): void {
        this.cards = [];
        for (let i = 0; i < 8; i++) {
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
            this.currentScore++;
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

    private async updateScore(): Promise<void> {
        if (this.currentScore > this.bestScore) {
            this.bestScore = this.currentScore;
            localStorage.setItem('memoryGameBestScore', this.bestScore.toString());
        }
        this.renderScores();
    }

    private checkWinCondition(): void {
        const allMatched = this.cards.every(card => card.matched);
        
        if (allMatched) {
            setTimeout(() => {
                alert('🎉 You Win! Congratulations!');
                this.resetGame();
            }, 500);
        }
    }

    private async resetGame(): Promise<void> {
        this.currentScore = 0;
        this.state = 0;
        this.firstCard = null;
        this.secondCard = null;
        this.lockBoard = false;
        await this.start();
    }

    private renderCards(): void {
        const gameBoard = document.getElementById('game-board');
        if (!gameBoard) return;

        gameBoard.innerHTML = '';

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

const game = new MemoryGame();
game.start();
