// The Wi-Fi pop-up: phones that join the lights Wi-Fi open the remote by
// themselves, the way hotel Wi-Fi opens its sign-in page. It needs the lights
// router to hand out this computer as its Wi-Fi's DNS server (see
// JOYA-URUGUAY.md). A phone that joins then looks up its "am I online?" page,
// gets this computer's address, and asks it for the page on port 80, which
// sends it on to the remote. On any other network nobody asks, so nothing
// changes.
const dgram = require("dgram");
const http = require("http");
const os = require("os");

const REMOTE_PORT = 3000;
const TYPE_A = 1;
// Seconds a phone may keep an answer.
const TTL = 10;

const toNumber = (ip) => ip.split(".").reduce((n, part) => n * 256 + Number(part), 0);

// This computer's address on the network the asker is on.
function addressFor(asker) {
  const ip = String(asker || "").replace(/^::ffff:/, "");
  const own = Object.values(os.networkInterfaces())
    .flat()
    .filter((entry) => entry && (entry.family === "IPv4" || entry.family === 4));
  const sameNetwork = own.find((entry) => {
    const mask = toNumber(entry.netmask);
    return ((toNumber(entry.address) & mask) >>> 0) === ((toNumber(ip) & mask) >>> 0);
  });
  const anyNetwork = own.find((entry) => !entry.internal);
  return (sameNetwork || anyNetwork || { address: "127.0.0.1" }).address;
}

// The answer to a DNS query: every name is this computer. Only A records get
// an answer; AAAA, HTTPS and the rest get none, so phones use the IPv4 one.
function answer(query, address) {
  const flags = query.readUInt16BE(2);
  if (flags & 0x8000) {
    return null; // an answer, not a query
  }
  const header = Buffer.alloc(12);
  query.copy(header, 0, 0, 2); // the query's id
  // Anything but a standard query with a question: "not implemented".
  const notImplemented = () => {
    header.writeUInt16BE(0x8000 | (flags & 0x7900) | 4, 2);
    return header;
  };
  if ((flags >> 11) & 0xf || query.readUInt16BE(4) === 0) {
    return notImplemented();
  }
  // The question: the name, label by label, then its type and class.
  let end = 12;
  while (query[end] !== 0) {
    if (end >= query.length || query[end] & 0xc0) {
      return null;
    }
    end += query[end] + 1;
  }
  end += 5;
  if (end > query.length) {
    return notImplemented();
  }
  const isA = query.readUInt16BE(end - 4) === TYPE_A;
  // A response, authoritative, recursion available, recursion desired as asked.
  header.writeUInt16BE(0x8480 | (flags & 0x0100), 2);
  header.writeUInt16BE(1, 4);
  header.writeUInt16BE(isA ? 1 : 0, 6);
  const parts = [header, query.subarray(12, end)];
  if (isA) {
    const record = Buffer.alloc(16);
    record.writeUInt16BE(0xc00c, 0); // the name, as in the question
    record.writeUInt16BE(TYPE_A, 2);
    record.writeUInt16BE(1, 4); // class IN
    record.writeUInt32BE(TTL, 6);
    record.writeUInt16BE(4, 10);
    address.split(".").forEach((part, i) => record.writeUInt8(Number(part), 12 + i));
    parts.push(record);
  }
  return Buffer.concat(parts);
}

function startDns() {
  const socket = dgram.createSocket("udp4");
  socket.on("message", (query, asker) => {
    let reply = null;
    try {
      reply = answer(query, addressFor(asker.address));
    } catch (err) {
      // Not DNS: no answer.
    }
    if (reply) {
      socket.send(reply, asker.port, asker.address);
    }
  });
  socket.on("listening", () => console.log("Wi-Fi pop-up: DNS on port 53"));
  socket.on("error", (err) => {
    console.warn(`Wi-Fi pop-up: no DNS on port 53 (${err.code || err.message})`);
    socket.close();
  });
  socket.bind(53);
}

function startWeb() {
  const server = http.createServer((req, res) => {
    const address = addressFor(req.socket.remoteAddress);
    res.writeHead(302, { Location: `http://${address}:${REMOTE_PORT}/`, "Cache-Control": "no-store" });
    res.end();
  });
  server.on("listening", () => console.log("Wi-Fi pop-up: web page on port 80"));
  server.on("error", (err) => console.warn(`Wi-Fi pop-up: no web page on port 80 (${err.code || err.message})`));
  server.listen(80);
}

exports.startCaptivePortal = function startCaptivePortal() {
  startDns();
  startWeb();
};
