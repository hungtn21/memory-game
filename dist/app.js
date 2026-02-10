import { env } from './env.js';
// Unsplash API configuration
const UNSPLASH_ACCESS_KEY = env.ACCESS_KEY;
async function prepareGameImages() {
    try {
        // Fetch 8 ảnh random từ Official Unsplash API
        const response = await fetch(`https://api.unsplash.com/photos/random?count=8&query=animals`, {
            headers: {
                Authorization: `Client-ID ${UNSPLASH_ACCESS_KEY}`
            }
        });
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const photos = await response.json();
        // Extract image URLs (small size - 400x300)
        const imageUrls = photos.map((photo) => photo.urls.small);
        return imageUrls;
    }
    catch (error) {
        console.error('Error fetching images from Unsplash:', error);
        // Fallback: return placeholder images
        return Array(8).fill('https://via.placeholder.com/200');
    }
}
class MemoryGame {
    constructor() {
        this.cards = [];
        this.bestScore = 0;
        this.currentScore = 0;
        this.state = 0; // 0: waiting for first card, 1: waiting for second card
        this.firstCard = null;
        this.secondCard = null;
        this.lockBoard = false; // Prevent clicking during card comparison
        // Load best score from localStorage
        const savedBestScore = localStorage.getItem('memoryGameBestScore');
        if (savedBestScore) {
            this.bestScore = parseInt(savedBestScore, 10);
        }
    }
    // Method async để khởi tạo game
    async start() {
        const images = await prepareGameImages();
        this.initializeCards(images);
        this.shuffleCards();
        this.renderCards();
        this.renderScores();
        console.log('Game started with cards:', this.cards);
    }
    initializeCards(images) {
        this.cards = [];
        // Tạo 8 cặp cards (16 cards total)
        for (let i = 0; i < 8; i++) {
            // Card thứ nhất của cặp
            this.cards.push({
                id: i * 2,
                value: images[i] ?? '',
                flipped: false,
                matched: false
            });
            // Card thứ hai của cặp (duplicate)
            this.cards.push({
                id: i * 2 + 1,
                value: images[i] ?? '',
                flipped: false,
                matched: false
            });
        }
    }
    shuffleCards() {
        for (let i = this.cards.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const temp = this.cards[i];
            if (temp && this.cards[j]) {
                this.cards[i] = this.cards[j];
                this.cards[j] = temp;
            }
        }
    }
    handleCardSelection(cardId) {
        const card = this.cards.find(c => c.id === cardId);
        // Prevent invalid clicks
        if (!card || card.matched || this.lockBoard) {
            return;
        }
        if (card.flipped) {
            //Flip again
            card.flipped = false;
            this.updateCardDisplay(card);
            this.resetSelection();
            this.state = 0;
            return; // Ignore if card is already flipped
        }
        // Flip the card
        card.flipped = true;
        this.updateCardDisplay(card);
        if (this.state === 0) {
            // First card selected
            this.firstCard = card;
            this.state = 1;
        }
        else if (this.state === 1) {
            // Second card selected
            this.secondCard = card;
            this.state = 0;
            this.lockBoard = true;
            // Check if cards match
            this.checkForMatch();
        }
    }
    checkForMatch() {
        if (!this.firstCard || !this.secondCard)
            return;
        const isMatch = this.firstCard.value === this.secondCard.value;
        if (isMatch) {
            // Cards match!
            this.firstCard.matched = true;
            this.secondCard.matched = true;
            this.currentScore++;
            this.updateScore();
            // Reset selection
            this.resetSelection();
            // Check if game is won
            this.checkWinCondition();
        }
        else {
            // Cards don't match - flip them back after delay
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
    resetSelection() {
        this.firstCard = null;
        this.secondCard = null;
        this.lockBoard = false;
    }
    async updateScore() {
        // Update best score if current is higher
        if (this.currentScore > this.bestScore) {
            this.bestScore = this.currentScore;
            localStorage.setItem('memoryGameBestScore', this.bestScore.toString());
        }
        this.renderScores();
    }
    checkWinCondition() {
        const allMatched = this.cards.every(card => card.matched);
        if (allMatched) {
            setTimeout(() => {
                alert('🎉 You Win! Congratulations!');
                this.resetGame();
            }, 500);
        }
    }
    async resetGame() {
        this.currentScore = 0;
        this.state = 0;
        this.firstCard = null;
        this.secondCard = null;
        this.lockBoard = false;
        // Restart the game with new images
        await this.start();
    }
    renderCards() {
        const gameBoard = document.getElementById('game-board');
        if (!gameBoard)
            return;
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
            // Add click event listener
            cardElement.addEventListener('click', () => {
                this.handleCardSelection(card.id);
            });
            gameBoard.appendChild(cardElement);
        });
    }
    updateCardDisplay(card) {
        const cardElement = document.querySelector(`[data-card-id="${card.id}"]`);
        if (!cardElement)
            return;
        if (card.flipped || card.matched) {
            cardElement.classList.add('flipped');
        }
        else {
            cardElement.classList.remove('flipped');
        }
        if (card.matched) {
            cardElement.classList.add('matched');
        }
    }
    renderScores() {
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
// Khởi tạo game với async pattern
const game = new MemoryGame();
game.start();
//# sourceMappingURL=app.js.map