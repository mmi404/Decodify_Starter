import { bus } from '@/core/EventBus';

/**
 * Run state that must survive a scene restart: lives, coins, score.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run.
 */
class GameState {
  lives = 3;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  /** Points earned in the current level (saved as the level best). */
  levelScore = 0;
  currentLevelId = '';

  startRun(levelId: string): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.credits = 3;
    this.startLevel(levelId);
  }

  /** Entering a new level keeps lives/score, resets per-level counters. */
  startLevel(levelId: string): void {
    this.currentLevelId = levelId;
    this.levelCoins = 0;
    this.levelScore = 0;
    this.levelTimeMs = 0;
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  addScore(points: number): void {
    this.score += points;
    this.levelScore += points;
    bus.emit('score:changed', { score: this.score });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  reset(): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.levelScore = 0;
    this.currentLevelId = '';
    this.levelTimeMs = 0;
    this.credits = 3;
  }

  /** Elapsed time for the current level attempt, in milliseconds. */
  levelTimeMs = 0;

  /** Advance the level timer. Ignores non-finite or negative deltas. */
  tick(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) return;
    this.levelTimeMs += deltaMs;
  }

  /** Arcade continue credits remaining for the current run. */
  credits = 3;

  /** Spend one credit. Returns false when none remain. */
  useCredit(): boolean {
    if (this.credits <= 0) return false;
    this.credits -= 1;
    return true;
  }

  /** Restore lives and halve score after spending a credit. */
  continueRun(): void {
    this.lives = 3;
    bus.emit('lives:changed', { lives: this.lives });
    this.score = Math.floor(this.score / 2);
    bus.emit('score:changed', { score: this.score });
  }
}

export const gameState = new GameState();
