// Phone-to-phone messages over free public MQTT relays. Every message carries the
// sender's whole state, so a lost one is repaired by the next. It goes through every
// relay that connects, and repeats are dropped by sequence number.
// Only tap counts and prize numbers are sent: nothing personal, as relays are public.
const Link = (() => {
  const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const local = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('relay');
  let clients = [], seq = 0;

  function open(code, role, onMessage) {
    close();
    const base = 'xmas-cracker-tap-2026/' + code + '/';
    const mine = base + role, theirs = base + (role === 'a' ? 'b' : 'a');
    const seen = {};
    clients = (local ? local.split(',') : RELAYS).map(url => {
      const c = mqtt.connect(url, { connectTimeout: 8000, reconnectPeriod: 1500, keepalive: 20, queueQoSZero: false, clean: true });
      c.on('connect', () => c.subscribe(theirs));
      c.on('error', () => {}); // the client retries by itself
      c.on('message', (topic, raw) => {
        let m;
        try { m = JSON.parse(raw.toString()); } catch { return; }
        if (!m || typeof m.i !== 'string' || !Number.isFinite(m.s) || m.s <= (seen[m.i] || 0)) return;
        seen[m.i] = m.s;
        onMessage(m);
      });
      return { c, mine };
    });
  }
  function send(state) {
    seq = Math.max(seq + 1, Date.now()); // still increases after a reload
    const text = JSON.stringify({ ...state, s: seq });
    for (const { c, mine } of clients) if (c.connected) c.publish(mine, text);
  }
  function close() { for (const { c } of clients) c.end(true); clients = []; }
  return { open, send, close, up: () => clients.some(x => x.c.connected) };
})();
