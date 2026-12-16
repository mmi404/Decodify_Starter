import { describe, expect, it } from 'vitest';
import { gameState } from '@/systems/GameState';

describe('GameState credits', () => {
  it('useCredit returns true three times then false', () => {
    gameState.reset();
    expect(gameState.useCredit()).toBe(true);
    expect(gameState.useCredit()).toBe(true);
    expect(gameState.useCredit()).toBe(true);
    expect(gameState.useCredit()).toBe(false);
    expect(gameState.credits).toBe(0);
  });

  it('continueRun restores lives, halves score, and keeps coins', () => {
    gameState.reset();
    gameState.lives = 0;
    gameState.score = 151;
    gameState.coins = 12;

    gameState.continueRun();

    expect(gameState.lives).toBe(3);
    expect(gameState.score).toBe(75);
    expect(gameState.coins).toBe(12);
  });

  it('startRun refills credits to 3', () => {
    gameState.reset();
    gameState.credits = 0;
    gameState.startRun('1-1');
    expect(gameState.credits).toBe(3);
  });
});

describe('GameState coin counters', () => {
  it('counts coins in the level and in the run', () => {
    gameState.reset();
    gameState.startRun('1-1');

    gameState.addCoin();
    gameState.addCoin();

    expect(gameState.levelCoins).toBe(2);
    expect(gameState.coins).toBe(2);
  });

  it('startLevel resets the level count but keeps the run count', () => {
    gameState.reset();
    gameState.startRun('1-1');
    gameState.addCoin();
    gameState.addCoin();
    gameState.addCoin();

    gameState.startLevel('1-2');

    // The result screen shows the level's coins, next to a per-level best.
    expect(gameState.levelCoins).toBe(0);
    // The run count is what the HUD shows, and it carries across levels.
    expect(gameState.coins).toBe(3);
  });

  it('counts points in the level and in the run', () => {
    gameState.reset();
    gameState.startRun('1-1');

    gameState.addScore(50);

    expect(gameState.levelScore).toBe(50);
    expect(gameState.score).toBe(50);
  });

  it('startLevel resets the level points but keeps the run score', () => {
    gameState.reset();
    gameState.startRun('1-1');
    gameState.addScore(50);

    gameState.startLevel('1-2');
    gameState.addScore(20);

    // The level best is per level, so the points of the first level must not
    // end up in the second level's best.
    expect(gameState.levelScore).toBe(20);
    expect(gameState.score).toBe(70);
  });
});
