// ROLE: Encode, validate, send, and receive triple-answer chat payloads.
const prefix = '[omq-triple-answers:v1:';
const suffix = ']';

function encodeText(value) {
  const bytes = new TextEncoder().encode(value);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeText(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - base64.length % 4) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, character => character.charCodeAt(0)));
}

const fieldKinds = ['ARTIST', 'TITLE', 'CREATOR'];
const scoreKinds = ['artist', 'title', 'mapper'];
const results = new Set(['empty', 'correct', 'alias', 'wrong']);

export function encodePayload(payload) {
  return `${prefix}${encodeText(JSON.stringify(payload))}${suffix}`;
}

export function decodePayload(content) {
  if (typeof content !== 'string' || content.length > 5000 || !content.startsWith(prefix) || !content.endsWith(suffix)) return null;
  try {
    const payload = JSON.parse(decodeText(content.slice(prefix.length, -suffix.length)));
    if (payload.v !== 1 || typeof payload.room !== 'string' || !Number.isInteger(payload.round) || payload.round < 0) return null;
    if (!payload.answers || !fieldKinds.every(key => typeof payload.answers[key] === 'string' && payload.answers[key].length <= 300)) return null;
    if (!payload.results || !fieldKinds.every(key => results.has(payload.results[key]))) return null;
    if (!payload.scores || !scoreKinds.every(key => Number.isInteger(payload.scores[key]) && payload.scores[key] >= 0)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function createPayloadChannel(client, session, settings, log) {
  client.setMessageFilter(message => {
    const payload = decodePayload(message?.content);
    if (!payload) return true;
    const accepted = session.receivePayload(message.senderId, message.senderUsername, payload);
    log(accepted ? 'payload-accepted' : 'payload-rejected', { senderId: String(message.senderId), round: payload.round });
    return settings.get('debug');
  });

  return {
    send(payload) {
      client.sendChat(encodePayload(payload));
      log('payload-sent', { round: payload.round });
    }
  };
}
