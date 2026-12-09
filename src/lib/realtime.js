import { EventEmitter } from 'node:events';

// Simple in-process event bus for real-time SSE updates
export const realtimeBus = new EventEmitter();
realtimeBus.setMaxListeners(100);

export function emitClick(click) {
  realtimeBus.emit('click', click);
}

export function emitConversion(conversion) {
  realtimeBus.emit('conversion', conversion);
}
