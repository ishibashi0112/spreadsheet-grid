export const flushCount = { n: 0 };
export const idle: { queue: (() => void)[] } = { queue: [] };
export const scheduleIdleTask = (fn: () => void) => { idle.queue.push(fn); return () => { idle.queue = idle.queue.filter((f) => f !== fn); }; };
export const flushIdle = () => { flushCount.n += idle.queue.length; const q = idle.queue; idle.queue = []; q.forEach((f) => f()); };