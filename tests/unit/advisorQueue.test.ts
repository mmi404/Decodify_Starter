import { describe, expect, it } from 'vitest';
import {
  AdvisorQueue,
  DEFAULT_QUEUE_OPTIONS,
  LinePriority,
  moodFor,
  type AdvisorLine,
} from '../../src/ai/advisorQueue';

function line(
  text: string,
  priority: LinePriority = LinePriority.Normal,
): AdvisorLine {
  return { text, priority, source: 'tape', mood: 'happy' };
}

function makeQueue() {
  const clock = { t: 1000 };
  const queue = new AdvisorQueue(() => clock.t, {
    minReadMs: 2000,
    maxReadMs: 6000,
    gapMs: 500,
    maxQueueAgeMs: 8000,
  });
  return { clock, queue };
}

describe('AdvisorQueue', () => {
  it('shows the first line right away', () => {
    const { clock, queue } = makeQueue();
    const shown = queue.push(line('Welcome, courier.'), clock.t);
    expect(shown?.text).toBe('Welcome, courier.');
    expect(queue.active?.text).toBe('Welcome, courier.');
    expect(queue.pending).toBe(0);
  });

  it('never stacks two popups: a same-priority line waits in the queue', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('First'), clock.t);
    const shown = queue.push(line('Second'), clock.t);
    expect(shown).toBeUndefined();
    expect(queue.active?.text).toBe('First');
    expect(queue.pending).toBe(1);
  });

  it('lets a more important line replace a minor one', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('Chatter', LinePriority.Minor), clock.t);
    const shown = queue.push(line('Careful, jammer!', LinePriority.Important), clock.t);
    expect(shown?.text).toBe('Careful, jammer!');
    expect(queue.active?.text).toBe('Careful, jammer!');
    expect(queue.pending).toBe(0);
  });

  it('does not let a minor line cut in on an important one', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('Careful!', LinePriority.Important), clock.t);
    const shown = queue.push(line('Just chatting', LinePriority.Minor), clock.t);
    expect(shown).toBeUndefined();
    expect(queue.active?.text).toBe('Careful!');
    expect(queue.pending).toBe(1);
  });

  it('keeps the queued line waiting until the current one is gone', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('First'), clock.t);
    queue.push(line('Second'), clock.t);
    // The current line is dismissed; the gap has to pass first.
    clock.t += 100;
    queue.dismiss(clock.t);
    expect(queue.update(clock.t)).toBeUndefined();
    clock.t += 500;
    expect(queue.update(clock.t)?.text).toBe('Second');
    expect(queue.pending).toBe(0);
  });

  it('honours the minimum read time', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('Read me'), clock.t);
    queue.markTyped(clock.t);
    clock.t += 500;
    expect(queue.canDismiss(clock.t)).toBe(false);
    clock.t += 1500;
    expect(queue.canDismiss(clock.t)).toBe(true);
  });

  it('cannot dismiss a line that is still typing', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('Typing...'), clock.t);
    clock.t += 5000;
    expect(queue.canDismiss(clock.t)).toBe(false);
    queue.markTyped(clock.t);
    // Typed, but the minimum read time has not passed yet.
    expect(queue.canDismiss(clock.t)).toBe(false);
    clock.t += 2000;
    expect(queue.canDismiss(clock.t)).toBe(true);
  });

  it('goes stale after the maximum read time', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('Long one'), clock.t);
    clock.t += 5999;
    expect(queue.isStale(clock.t)).toBe(false);
    clock.t += 1;
    expect(queue.isStale(clock.t)).toBe(true);
  });

  it('drops queued lines that got too old to be useful', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('First'), clock.t);
    queue.push(line('Stale advice'), clock.t);
    clock.t += 8001;
    queue.dismiss(clock.t);
    expect(queue.update(clock.t)).toBeUndefined();
    expect(queue.pending).toBe(0);
  });

  it('drops the same line twice', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('Same'), clock.t);
    queue.push(line('Same'), clock.t);
    expect(queue.pending).toBe(0);
    queue.markTyped(clock.t);
    clock.t += 3000;
    queue.push(line('Same'), clock.t);
    expect(queue.pending).toBe(0);
  });

  it('swaps an equal-priority line once the current one was read', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('First'), clock.t);
    queue.markTyped(clock.t);
    clock.t += 2500;
    const shown = queue.push(line('Fresh news'), clock.t);
    expect(shown?.text).toBe('Fresh news');
  });

  it('does not swap an equal-priority line while the current one is typing', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('First'), clock.t);
    const shown = queue.push(line('Fresh news'), clock.t);
    expect(shown).toBeUndefined();
    expect(queue.pending).toBe(1);
  });

  it('ignores empty lines', () => {
    const { clock, queue } = makeQueue();
    expect(queue.push(line('   '), clock.t)).toBeUndefined();
    expect(queue.active).toBeUndefined();
  });

  it('clears everything on demand', () => {
    const { clock, queue } = makeQueue();
    queue.push(line('First'), clock.t);
    queue.push(line('Second'), clock.t);
    queue.clear();
    expect(queue.active).toBeUndefined();
    expect(queue.pending).toBe(0);
  });

  it('uses sensible defaults', () => {
    expect(DEFAULT_QUEUE_OPTIONS.minReadMs).toBeGreaterThan(0);
    expect(DEFAULT_QUEUE_OPTIONS.maxReadMs).toBeGreaterThan(DEFAULT_QUEUE_OPTIONS.minReadMs);
    expect(DEFAULT_QUEUE_OPTIONS.gapMs).toBeGreaterThanOrEqual(0);
    expect(DEFAULT_QUEUE_OPTIONS.maxQueueAgeMs).toBeGreaterThan(DEFAULT_QUEUE_OPTIONS.gapMs);
  });
});

describe('moodFor', () => {
  it('is excited for celebratory lines', () => {
    expect(moodFor('You beat par!')).toBe('excited');
    expect(moodFor('Decoded the gate, clean pull!')).toBe('excited');
  });

  it('is worried for warnings', () => {
    expect(moodFor('Careful, a jammer is close.')).toBe('worried');
    expect(moodFor('Spikes ahead, jump early.')).toBe('worried');
  });

  it('is happy for the rest', () => {
    expect(moodFor('Signal FM, coming at you through the static.')).toBe('happy');
  });

  it('worries when an important line warns about something', () => {
    expect(moodFor('Jammed! Move away and press C again.', LinePriority.Important)).toBe('worried');
  });

  it('worries for a critical hint', () => {
    expect(moodFor('The N is ahead and up high.', LinePriority.Critical)).toBe('worried');
  });
});
