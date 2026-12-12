import { EchoField, LagTrail } from './lag';

/**
 * The shared state of the Chromatic Lag.
 *
 * The trail and the echoes belong to the *level*, not to one entity: the
 * courier's history is written by the scene and read by every drone, and an
 * echo dropped by one pickup is seen by every drone.
 *
 * The singletons live here so the Phaser-free rules and the Phaser entities
 * can share them without importing Phaser into each other.
 */

/** Where the courier has been. */
export const lagTrail = new LagTrail();

/** The decoys of the courier currently in the world. */
export const echoField = new EchoField();

/** Forget the trail and every echo. Call when a level starts. */
export function resetLagState(x = 0, y = 0): void {
  lagTrail.reset(x, y);
  echoField.reset();
}
