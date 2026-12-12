import { describe, expect, it } from 'vitest';
import {
  CHANNEL_LIST,
  SLOTS_PER_CHANNEL,
  channelByKey,
  channelByNumber,
  channelLabel,
  channelOfLevelId,
  channelSlotId,
  slotOfLevelId,
} from '@/channels/channels';
import {
  allLevels,
  channelGuide,
  channelGuideEntry,
  finalLevelId,
  getLevel,
  levelAt,
  levelCount,
  levelNumber,
  nextLevel,
  previousLevel,
} from '@/levels/worlds';

describe('the channel guide', () => {
  it('has five channels of eight slots', () => {
    expect(CHANNEL_LIST).toHaveLength(5);
    expect(SLOTS_PER_CHANNEL).toBe(8);
    for (const channel of CHANNEL_LIST) {
      expect(channel.number).toBeGreaterThanOrEqual(1);
      expect(channel.number).toBeLessThanOrEqual(5);
      expect(channel.name.length).toBeGreaterThan(0);
      expect(channel.blurb.length).toBeGreaterThan(0);
      expect(channel.accentCss).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('numbers the channels 1 to 5 with no gaps', () => {
    expect(CHANNEL_LIST.map((channel) => channel.number)).toEqual([1, 2, 3, 4, 5]);
  });

  it('gives every channel its own key and theme', () => {
    const keys = CHANNEL_LIST.map((channel) => channel.key);
    expect(new Set(keys).size).toBe(keys.length);
    const themes = CHANNEL_LIST.map((channel) => channel.theme);
    expect(new Set(themes).size).toBe(themes.length);
  });

  it('names the fifth channel Signal Blackout', () => {
    expect(CHANNEL_LIST[4]?.name).toBe('Signal Blackout');
    expect(channelByNumber(5)?.key).toBe('blackout');
  });

  it('looks a channel up by number and by key', () => {
    expect(channelByNumber(2)?.name).toBe('Neon Dusk Strip');
    expect(channelByKey('vhs')?.number).toBe(4);
    expect(channelByNumber(9)).toBeUndefined();
    expect(channelByKey('nope')).toBeUndefined();
  });

  it('labels channels as CH 01', () => {
    expect(channelLabel(CHANNEL_LIST[0]!)).toBe('CH 01');
    expect(channelLabel(CHANNEL_LIST[4]!)).toBe('CH 05');
  });
});

describe('level ids', () => {
  it('reads the channel and the slot out of an id', () => {
    expect(channelOfLevelId('3-4')?.number).toBe(3);
    expect(slotOfLevelId('3-4')).toBe(4);
    expect(channelOfLevelId('1-1')?.number).toBe(1);
    expect(slotOfLevelId('1-1')).toBe(1);
  });

  it('returns nothing for ids that are not channel slots', () => {
    expect(channelOfLevelId('runtime-level')).toBeUndefined();
    expect(slotOfLevelId('runtime-level')).toBeUndefined();
    expect(channelOfLevelId('9-1')).toBeUndefined();
  });

  it('builds ids from a channel and a slot', () => {
    expect(channelSlotId(3, 4)).toBe('3-4');
    expect(channelSlotId(1, 1)).toBe('1-1');
    expect(channelSlotId(1, 9)).toBeUndefined();
    expect(channelSlotId(0, 1)).toBeUndefined();
    expect(channelSlotId(1, 0)).toBeUndefined();
  });
});

describe('the level registry', () => {
  it('lists every channel with eight slots', () => {
    const guide = channelGuide();
    expect(guide).toHaveLength(5);
    for (const entry of guide) {
      expect(entry.slots).toHaveLength(SLOTS_PER_CHANNEL);
      entry.slots.forEach((slot, index) => {
        expect(slot.slot).toBe(index + 1);
      });
    }
  });

  it('puts the authored levels in the right channels', () => {
    expect(channelGuideEntry(1)?.slots.filter((slot) => slot.level).length).toBe(8);
    expect(channelGuideEntry(2)?.slots.filter((slot) => slot.level).length).toBe(8);
    expect(channelGuideEntry(3)?.slots.filter((slot) => slot.level).length).toBe(8);
    expect(channelGuideEntry(4)?.slots.filter((slot) => slot.level).length).toBe(8);
    expect(channelGuideEntry(5)?.slots.filter((slot) => slot.level).length).toBe(8);
  });

  it('keeps empty slots after the authored ones', () => {
    // Every channel is full now, so every slot on every channel is taken.
    for (const number of [1, 2, 3, 4, 5]) {
      const slots = channelGuideEntry(number)?.slots ?? [];
      for (const slot of slots) {
        expect(slot.level?.id).toBe(`${number}-${slot.slot}`);
      }
    }
  });

  it('lists levels in guide order', () => {
    expect(allLevels().map((level) => level.id)).toEqual([
      '1-1',
      '1-2',
      '1-3',
      '1-4',
      '1-5',
      '1-6',
      '1-7',
      '1-8',
      '2-1',
      '2-2',
      '2-3',
      '2-4',
      '2-5',
      '2-6',
      '2-7',
      '2-8',
      '3-1',
      '3-2',
      '3-3',
      '3-4',
      '3-5',
      '3-6',
      '3-7',
      '3-8',
      '4-1',
      '4-2',
      '4-3',
      '4-4',
      '4-5',
      '4-6',
      '4-7',
      '4-8',
      '5-1',
      '5-2',
      '5-3',
      '5-4',
      '5-5',
      '5-6',
      '5-7',
      '5-8',
    ]);
    expect(levelCount()).toBe(40);
  });

  it('finds a level by id and by channel slot', () => {
    expect(getLevel('1-3')?.id).toBe('1-3');
    expect(getLevel('1-8')?.id).toBe('1-8');
    expect(getLevel('2-8')?.id).toBe('2-8');
    expect(levelAt(1, 8)?.id).toBe('1-8');
    expect(levelAt(2, 1)?.id).toBe('2-1');
    expect(levelAt(2, 8)?.id).toBe('2-8');
    expect(levelAt(2, 9)).toBeUndefined();
    expect(getLevel('nope')).toBeUndefined();
  });

  it('walks forwards and backwards, skipping empty slots', () => {
    expect(nextLevel('1-1')?.id).toBe('1-2');
    expect(nextLevel('1-2')?.id).toBe('1-3');
    expect(nextLevel('1-3')?.id).toBe('1-4');
    expect(nextLevel('1-7')?.id).toBe('1-8');
    expect(nextLevel('1-8')?.id).toBe('2-1');
    expect(nextLevel('2-1')?.id).toBe('2-2');
    expect(nextLevel('2-7')?.id).toBe('2-8');
    expect(nextLevel('2-8')?.id).toBe('3-1');
    expect(nextLevel('3-1')?.id).toBe('3-2');
    expect(nextLevel('3-7')?.id).toBe('3-8');
    expect(nextLevel('3-8')?.id).toBe('4-1');
    expect(nextLevel('4-1')?.id).toBe('4-2');
    expect(nextLevel('4-7')?.id).toBe('4-8');
    expect(nextLevel('4-8')?.id).toBe('5-1');
    expect(nextLevel('5-7')?.id).toBe('5-8');
    expect(nextLevel('5-8')).toBeUndefined();
    expect(previousLevel('1-1')).toBeUndefined();
    expect(previousLevel('4-1')?.id).toBe('3-8');
    expect(previousLevel('4-2')?.id).toBe('4-1');
    expect(previousLevel('3-2')?.id).toBe('3-1');
    expect(previousLevel('5-1')?.id).toBe('4-8');
    expect(previousLevel('5-8')?.id).toBe('5-7');
  });

  it('ends on the last authored level, not a hard-coded id', () => {
    expect(finalLevelId()).toBe('5-8');
    expect(levelNumber('1-1')).toBe(1);
    expect(levelNumber('4-1')).toBe(25);
    expect(levelNumber('4-8')).toBe(32);
    expect(levelNumber('5-1')).toBe(33);
    expect(levelNumber('5-8')).toBe(40);
    expect(levelNumber('nope')).toBe(0);
  });
});
