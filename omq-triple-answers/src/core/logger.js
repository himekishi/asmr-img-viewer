// ROLE: Emit structured lifecycle logs only from debug builds.
import { settings } from './settings.js';

export function log(event, details) {
  if (typeof __DEV__ !== 'undefined' && __DEV__ && settings.get('debug')) {
    console.debug(`[omq-triple-answers] ${event}`, details ?? '');
  }
}
