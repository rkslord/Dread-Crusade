/** PeerJS transport. Uses the free public PeerJS broker for signalling; game data is P2P. */
import Peer, { type DataConnection } from 'peerjs';
import type { Link } from './protocol';

const PREFIX = 'dread-crusade-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alikes
export const CODE_LENGTH = 5;

const randomCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (n) => ALPHABET[n % 32]).join('');

function toLink(conn: DataConnection): Link<any, any> {
  return {
    send: (msg) => {
      if (conn.open) void conn.send(msg);
    },
    onMessage: (cb) => void conn.on('data', cb),
    onClose: (cb) => {
      conn.on('close', cb);
      conn.on('error', cb);
    },
    close: () => conn.close(),
    get congested() {
      return (conn.dataChannel?.bufferedAmount ?? 0) > 64 * 1024;
    },
  };
}

/** Short ICE summary for bug reports; phones have no console. Contains no addresses. */
async function describeIce(pc: RTCPeerConnection | undefined): Promise<string> {
  if (!pc) return '';
  const stats = [...(await pc.getStats()).values()];
  const types = (kind: string) =>
    [...new Set(stats.filter((s) => s.type === kind).map((s) => s.candidateType))].join('+') || 'none';
  return ` [ice ${pc.iceConnectionState}; mine ${types('local-candidate')}; host ${types('remote-candidate')}]`;
}

/** Registers a peer id with the broker, or rejects. */
function openPeer(id?: string): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id) : new Peer();
    const timer = setTimeout(() => fail(new Error('timeout')), 10_000);
    const fail = (e: Error) => {
      clearTimeout(timer);
      peer.destroy();
      reject(e);
    };
    peer.once('error', fail);
    peer.once('open', () => {
      clearTimeout(timer);
      peer.off('error', fail);
      // Losing the broker only blocks new joins; try to get it back.
      peer.on('disconnected', () => setTimeout(() => !peer.destroyed && peer.reconnect(), 2000));
      peer.on('error', (e) => console.warn('peer:', e.type));
      window.addEventListener('pagehide', () => peer.destroy());
      resolve(peer);
    });
  });
}

export async function hostRoom(onJoin: (link: Link<any, any>) => void): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const code = randomCode();
    try {
      const peer = await openPeer(PREFIX + code);
      peer.on('connection', (conn) => conn.on('open', () => onJoin(toLink(conn))));
      return code;
    } catch (e) {
      if ((e as { type?: string }).type !== 'unavailable-id' || attempt >= 3) throw e;
    }
  }
}

export async function joinRoom(code: string): Promise<Link<any, any>> {
  const peer = await openPeer();
  return new Promise((resolve, reject) => {
    const conn = peer.connect(PREFIX + code, { reliable: true });
    const fail = (message: string) => {
      clearTimeout(timer);
      peer.destroy();
      reject(new Error(message));
    };
    // Grab it now: PeerJS drops the reference when a connection fails.
    const pc: RTCPeerConnection | undefined = conn.peerConnection;
    const timer = setTimeout(async () => {
      const detail = await describeIce(pc).catch(() => '');
      fail(`Found the host, but no direct link opened.${detail}`);
    }, 15_000);
    const onError = (e: { type: string }) =>
      fail(e.type === 'peer-unavailable' ? 'No crusade has that code.' : 'Connection failed.');
    peer.once('error', onError);
    conn.once('open', () => {
      clearTimeout(timer);
      peer.off('error', onError);
      resolve(toLink(conn));
    });
  });
}
