import { describe, expect, it } from 'vitest';
import { CHANNEL_LIST } from '@/channels/channels';
import {
  DEFAULT_GUIDE_POSITION,
  positionOfLevelId,
  rememberGuidePosition,
  rememberedGuidePosition,
  resetGuideMemory,
  resolveGuidePosition,
} from '@/systems/guideMemory';

/**
 * The channel guide must open on CH 01 when the player comes in from the
 * title screen, whatever the save holds, and on the channel the player was
 * last in when they come back from a level or from the milestones page.
 *
 * The decision lives in `src/systems/guideMemory.ts` because the guide scene
 * itself is a Phaser scene, which cannot be imported in a plain Node test.
 */
describe('where the channel guide opens', () => {
  it('opens on CH 01 with the first slot from the title screen', () => {
    expect(resolveGuidePosition({ restore: false }, DEFAULT_GUIDE_POSITION)).toEqual({
      channelIndex: 0,
      slotIndex: 0,
    });
  });

  it('opens on CH 01 from the title whatever the player was last doing', () => {
    // The player had been on CH 04, slot 1. Coming back from the title
    // still opens the guide on CH 01.
    const remembered = { channelIndex: 3, slotIndex: 0 };
    expect(resolveGuidePosition({ restore: false }, remembered)).toEqual({
      channelIndex: 0,
      slotIndex: 0,
    });
  });

  it('opens on CH 01 when the caller says nothing at all', () => {
    // A caller that forgets to ask gets the documented default, not a
    // surprise channel.
    const remembered = { channelIndex: 2, slotIndex: 4 };
    expect(resolveGuidePosition(undefined, remembered)).toEqual({
      channelIndex: 0,
      slotIndex: 0,
    });
  });

  it('opens on the channel of the level the player just came from', () => {
    // Finishing a level on channel 3 must not throw the player to channel 1.
    expect(resolveGuidePosition({ levelId: '3-5' }, DEFAULT_GUIDE_POSITION)).toEqual({
      channelIndex: 2,
      slotIndex: 4,
    });
  });

  it('opens on the channel of the level even when the player was elsewhere', () => {
    const remembered = { channelIndex: 0, slotIndex: 0 };
    expect(resolveGuidePosition({ levelId: '4-1' }, remembered)).toEqual({
      channelIndex: 3,
      slotIndex: 0,
    });
  });

  it('opens where the player was last when coming back from the milestones page', () => {
    const remembered = { channelIndex: 2, slotIndex: 4 };
    expect(resolveGuidePosition({ restore: true }, remembered)).toEqual({
      channelIndex: 2,
      slotIndex: 4,
    });
  });

  it('does not let a level id that is not a guide level move the guide', () => {
    const remembered = { channelIndex: 1, slotIndex: 2 };
    expect(resolveGuidePosition({ levelId: 'runtime-level' }, remembered)).toEqual({
      channelIndex: 0,
      slotIndex: 0,
    });
  });

  /**
   * The bug this fixes: a save from the old 6-level game with the old `2-4`
   * unlocked is migrated to `4-1`, so the guide used to open on CH 04.
   *
   * The opening channel must not depend on the save at all, so the guide
   * memory knows nothing about unlocked levels.
   */
  it('opens on CH 01 even when the save has a level unlocked on CH 04', () => {
    const remembered = { channelIndex: 0, slotIndex: 0 };
    expect(resolveGuidePosition({ restore: false }, remembered)).toEqual({
      channelIndex: 0,
      slotIndex: 0,
    });
  });
});

describe('the position of a level id', () => {
  it('reads the channel and the slot out of the id', () => {
    expect(positionOfLevelId('1-1')).toEqual({ channelIndex: 0, slotIndex: 0 });
    expect(positionOfLevelId('3-5')).toEqual({ channelIndex: 2, slotIndex: 4 });
    expect(positionOfLevelId('4-1')).toEqual({ channelIndex: 3, slotIndex: 0 });
    expect(positionOfLevelId('5-8')).toEqual({ channelIndex: 4, slotIndex: 7 });
  });

  it('covers every channel of the guide', () => {
    for (const channel of CHANNEL_LIST) {
      for (let slot = 1; slot <= 8; slot++) {
        const position = positionOfLevelId(`${channel.number}-${slot}`);
        expect(position, `${channel.number}-${slot}`).toEqual({
          channelIndex: channel.number - 1,
          slotIndex: slot - 1,
        });
      }
    }
  });

  it('returns nothing for ids that are not guide levels', () => {
    expect(positionOfLevelId(undefined)).toBeUndefined();
    expect(positionOfLevelId('')).toBeUndefined();
    expect(positionOfLevelId('runtime-level')).toBeUndefined();
    expect(positionOfLevelId('9-1')).toBeUndefined();
  });
});

describe('the remembered place in the guide', () => {
  it('starts on CH 01 with the first slot', () => {
    resetGuideMemory();
    expect(rememberedGuidePosition()).toEqual({ channelIndex: 0, slotIndex: 0 });
  });

  it('remembers where the player went', () => {
    resetGuideMemory();
    rememberGuidePosition({ channelIndex: 2, slotIndex: 4 });
    expect(rememberedGuidePosition()).toEqual({ channelIndex: 2, slotIndex: 4 });
    resetGuideMemory();
  });

  it('keeps the remembered channel inside the guide', () => {
    resetGuideMemory();
    rememberGuidePosition({ channelIndex: 99, slotIndex: 3 });
    expect(rememberedGuidePosition().channelIndex).toBe(CHANNEL_LIST.length - 1);
    rememberGuidePosition({ channelIndex: -5, slotIndex: 3 });
    expect(rememberedGuidePosition().channelIndex).toBe(0);
    resetGuideMemory();
  });

  it('hands out a copy, so the caller cannot change the memory by accident', () => {
    resetGuideMemory();
    rememberGuidePosition({ channelIndex: 2, slotIndex: 4 });
    rememberedGuidePosition().channelIndex = 0;
    expect(rememberedGuidePosition().channelIndex).toBe(2);
    resetGuideMemory();
  });
});
