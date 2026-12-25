import { getToken } from './api.js';

class RealtimeClient {
  constructor() {
    this.ws = null;
    this.listeners = new Map(); // channel -> Set<fn>
    this.reconnectTimer = null;
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const token = getToken();
    const url = `${proto}//${window.location.host}/ws${token ? `?token=${encodeURIComponent(token)}` : ''}`;

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      for (const channel of this.listeners.keys()) {
        ws.send(JSON.stringify({ type: 'subscribe', channel }));
      }
    };

    ws.onmessage = (evt) => {
      let msg;
      try {
        msg = JSON.parse(evt.data);
      } catch {
        return;
      }
      if (msg.channel && this.listeners.has(msg.channel)) {
        for (const cb of this.listeners.get(msg.channel)) {
          cb(msg);
        }
      }
    };

    ws.onclose = () => {
      if (this.listeners.size > 0) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), 2000);
      }
    };
  }

  reconnectWithAuth() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.listeners.size > 0) {
      this.connect();
    }
  }

  subscribe(channel, callback) {
    if (!this.listeners.has(channel)) {
      this.listeners.set(channel, new Set());
    }
    this.listeners.get(channel).add(callback);
    this.connect();
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'subscribe', channel }));
    }

    return () => {
      const set = this.listeners.get(channel);
      if (set) {
        set.delete(callback);
        if (set.size === 0) {
          this.listeners.delete(channel);
          if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'unsubscribe', channel }));
          }
        }
      }
    };
  }

  sendTyping(channel) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'typing', channel }));
    }
  }
}

export const realtime = new RealtimeClient();
