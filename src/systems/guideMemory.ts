import { CHANNEL_LIST, channelOfLevelId, slotOfLevelId } from '@/channels/channels';

/**
 * Where the channel guide opens: a channel and a slot, both 0-based.
 *
 * The guide must not work this out from the save. A save says which levels
 * the player has *unlocked*, not which channel they are *looking at*, and a
 * migrated save can unlock a level on any channel: the old `2-4` became
 * `4-1`, so a save from the 6-level game would open the guide on CH 04.
 *
 * So the callers of the guide say where it should open instead, and this
 * module holds the answer for the callers that only know "the player was
 * last here".
 */

/** A position in the channel guide. */
export interface GuidePosition {
  /** Index into `CHANNEL_LIST`: 0 is CH 01. */
  channelIndex: number;
  /** Index into the channel's slots: 0 is slot 1. */
  slotIndex: number;
}

/** CH 01, first slot: where the guide opens when the caller has no say. */
export const DEFAULT_GUIDE_POSITION: GuidePosition = { channelIndex: 0, slotIndex: 0 };

/**
 * What a caller can tell the guide when it starts it.
 *
 * - `levelId`: the level the player just came from. The guide opens on that
 *   level's channel, with that level's slot selected.
 * - `restore`: open where the player was last. Used by the milestones page,
 *   which knows no level of its own.
 * - neither: open on CH 01 with the first slot selected. This is the default,
 *   and the safe answer: a caller that forgets to ask gets the documented
 *   behaviour rather than a surprising channel.
 */
export interface GuideEntry {
  /** The level the player was just in, when the caller knows it. */
  levelId?: string;
  /** True to open where the player was last. */
  restore?: boolean;
}

/**
 * The channel and slot of a level id.
 *
 * Returns undefined for an id that is not a guide level, so a runtime level
 * or a typo cannot send the guide to a channel that does not exist.
 */
export function positionOfLevelId(levelId: string | undefined): GuidePosition | undefined {
  if (!levelId) return undefined;
  const channel = channelOfLevelId(levelId);
  const slot = slotOfLevelId(levelId);
  if (!channel || slot === undefined) return undefined;

  const channelIndex = CHANNEL_LIST.findIndex((entry) => entry.number === channel.number);
  if (channelIndex < 0) return undefined;

  return { channelIndex, slotIndex: slot - 1 };
}

/**
 * Where the guide should open, given what the caller asked for and where the
 * player was last.
 *
 * Pure: it reads the remembered position but never writes it.
 */
export function resolveGuidePosition(
  entry: GuideEntry | undefined,
  remembered: GuidePosition,
): GuidePosition {
  const fromLevel = positionOfLevelId(entry?.levelId);
  if (fromLevel) return fromLevel;

  if (entry?.restore) return { ...remembered };

  return { ...DEFAULT_GUIDE_POSITION };
}

/**
 * The last place the player was in the guide.
 *
 * Session state only: it is not written to the save file, so a reload starts
 * the guide on CH 01 again. It lives here rather than in `session` or
 * `GameState` because both of those are reset on the way back from a level,
 * which is exactly the moment this needs to survive.
 */
let remembered: GuidePosition = { ...DEFAULT_GUIDE_POSITION };

/** Where the player was last in the guide. */
export function rememberedGuidePosition(): GuidePosition {
  return { ...remembered };
}

/** Remember where the player is now. */
export function rememberGuidePosition(position: GuidePosition): void {
  remembered = {
    channelIndex: Math.max(0, Math.min(CHANNEL_LIST.length - 1, position.channelIndex)),
    slotIndex: Math.max(0, position.slotIndex),
  };
}

/** Forget the last place, so the guide opens on CH 01 again. */
export function resetGuideMemory(): void {
  remembered = { ...DEFAULT_GUIDE_POSITION };
}
