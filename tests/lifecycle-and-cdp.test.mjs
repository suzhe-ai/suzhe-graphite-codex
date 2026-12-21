import assert from "node:assert/strict";
import { execFile, execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[i] = c >>> 0;
}

const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const makeStoreZip = (files) => {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [rawName, rawData] of files) {
    const nameBuf = Buffer.from(rawName, "utf8");
    const dataBuf = Buffer.isBuffer(rawData) ? rawData : Buffer.from(String(rawData), "utf8");
    const crc = crc32(dataBuf);
    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt16LE(0, 6);
    localHdr.writeUInt16LE(0, 8);
    localHdr.writeUInt16LE(0, 10);
    localHdr.writeUInt16LE(0, 12);
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(dataBuf.length, 18);
    localHdr.writeUInt32LE(dataBuf.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);
    localParts.push(localHdr, nameBuf, dataBuf);

    const centralHdr = Buffer.alloc(46);
    centralHdr.writeUInt32LE(0x02014b50, 0);
    centralHdr.writeUInt16LE(20, 4);
    centralHdr.writeUInt16LE(20, 6);
    centralHdr.writeUInt16LE(0, 8);
    centralHdr.writeUInt16LE(0, 10);
    centralHdr.writeUInt16LE(0, 12);
    centralHdr.writeUInt16LE(0, 14);
    centralHdr.writeUInt32LE(crc, 16);
    centralHdr.writeUInt32LE(dataBuf.length, 20);
    centralHdr.writeUInt32LE(dataBuf.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt16LE(0, 30);
    centralHdr.writeUInt16LE(0, 32);
    centralHdr.writeUInt16LE(0, 34);
    centralHdr.writeUInt16LE(0, 36);
    centralHdr.writeUInt32LE(0, 38);
    centralHdr.writeUInt32LE(offset, 42);
    centralParts.push(centralHdr, nameBuf);
    offset += localHdr.length + nameBuf.length + dataBuf.length;
  }
  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, ...centralParts, eocd]);
};

const makeWsFrame = (payloadStr) => {
  const data = Buffer.from(payloadStr, "utf8");
  const len = data.length;
  if (len < 126) return Buffer.concat([Buffer.from([0x81, len]), data]);
  const hdr = Buffer.alloc(4);
  hdr[0] = 0x81;
  hdr[1] = 126;
  hdr.writeUInt16BE(len, 2);
  return Buffer.concat([hdr, data]);
};

const createMockCdpServer = (targetsFn) => {
  const evals = [];
  const server = http.createServer((req, res) => {
    if (req.url === "/json/list") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(targetsFn(server.address().port)));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  server.on("upgrade", (req, socket) => {
    socket.on("error", () => {});
    const key = req.headers["sec-websocket-key"];
    const accept = crypto
      .createHash("sha1")
      .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
      .digest("base64");
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    let buf = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 2) {
        const opcode = buf[0] & 0x0f;
        const masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f;
        let offset = 2;
        if (len === 126) {
          if (buf.length < 4) return;
          len = buf.readUInt16BE(2);
          offset = 4;
        } else if (len === 127) {
          if (buf.length < 10) return;
          len = Number(buf.readBigUInt64BE(2));
          offset = 10;
        }
        const maskLen = masked ? 4 : 0;
        if (buf.length < offset + maskLen + len) return;
        const payload = Buffer.alloc(len);
        if (masked) {
          const mask = buf.subarray(offset, offset + 4);
          const raw = buf.subarray(offset + 4, offset + 4 + len);
          for (let i = 0; i < len; i++) payload[i] = raw[i] ^ mask[i & 3];
        } else {
          buf.copy(payload, 0, offset, offset + len);
        }
        buf = buf.subarray(offset + maskLen + len);
        if (opcode === 8) {
          socket.end();
          return;
        }
        if (opcode === 1) {
          const msg = JSON.parse(payload.toString("utf8"));
          if (msg.method === "Runtime.evaluate") {
            const expr = String(msg.params && msg.params.expression ? msg.params.expression : "");
            evals.push({ path: req.url, expr });
          }
          socket.write(makeWsFrame(JSON.stringify({ id: msg.id, result: { result: { value: true } } })));
        }
      }
    });
  });

  return { server, evals };
};

test("install --dry-run performs zero writes", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-dry-"));
  try {
    const out = execFileSync(process.execPath, [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--dry-run"], {
      encoding: "utf8"
    });
    assert.match(out, /dry-run/i);
    assert.equal(fs.existsSync(path.join(tmpHome, ".codex")), false);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("install --lang zh works and rejects invalid --lang and --port", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-args-"));
  try {
    const zhOut = execFileSync(
      process.execPath,
      [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--dry-run", "--lang", "zh"],
      { encoding: "utf8" }
    );
    assert.match(zhOut, /将安装/);

    assert.throws(() => {
      execFileSync(process.execPath, [path.join(root, "scripts", "install.mjs"), "--lang", "fr"], { stdio: "pipe" });
    });
    assert.throws(() => {
      execFileSync(process.execPath, [path.join(root, "scripts", "install.mjs"), "--port", "99999"], { stdio: "pipe" });
    });
    assert.throws(() => {
      execFileSync(process.execPath, [path.join(root, "scripts", "install.mjs"), "--port", "abc"], { stdio: "pipe" });
    });
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("sandbox --home install preserves custom --port, writes UTF-16LE BOM vbs on Windows, backs up, and isolated uninstall never touches host", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-iso-"));
  const hostVbs =
    process.platform === "win32"
      ? path.join(
          process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
          "Microsoft",
          "Windows",
          "Start Menu",
          "Programs",
          "Startup",
          "SuzheCodexGraphiteDaemon.vbs"
        )
      : "";
  const hostVbsExistedBefore = hostVbs ? fs.existsSync(hostVbs) : false;

  try {
    const rt = path.join(tmpHome, ".codex", "suzhe-graphite");
    const userDir = path.join(rt, "user");
    fs.mkdirSync(userDir, { recursive: true });
    fs.writeFileSync(path.join(userDir, "custom.css"), "body{color:red}\n", "utf8");

    execFileSync(process.execPath, [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--port", "9444"], {
      stdio: "pipe"
    });
    assert.equal(fs.existsSync(path.join(rt, "installed.json")), true);
    assert.equal(fs.existsSync(path.join(rt, "daemon.mjs")), true);
    const cfg1 = JSON.parse(fs.readFileSync(path.join(userDir, "config.json"), "utf8"));
    assert.equal(cfg1.cdpPort, 9444);
    assert.notEqual(fs.readFileSync(path.join(userDir, "custom.css"), "utf8"), "body{color:red}\n");

    if (process.platform === "win32") {
      const vbsRaw = fs.readFileSync(path.join(rt, "launch-codex-silent.vbs"));
      assert.equal(vbsRaw[0], 0xff, "Windows .vbs launcher must start with UTF-16LE BOM 0xFF");
      assert.equal(vbsRaw[1], 0xfe, "Windows .vbs launcher must start with UTF-16LE BOM 0xFE");
    }

    execFileSync(process.execPath, [path.join(root, "scripts", "install.mjs"), "--home", tmpHome], { stdio: "pipe" });
    const cfg2 = JSON.parse(fs.readFileSync(path.join(userDir, "config.json"), "utf8"));
    assert.equal(cfg2.cdpPort, 9444, "Reinstall without --port must preserve existing custom cdpPort");

    execFileSync(process.execPath, [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--port", "9555"], {
      stdio: "pipe"
    });
    const cfg3 = JSON.parse(fs.readFileSync(path.join(userDir, "config.json"), "utf8"));
    assert.equal(cfg3.cdpPort, 9555, "Explicit --port on reinstall must override previous cdpPort");

    execFileSync(process.execPath, [path.join(root, "scripts", "uninstall.mjs"), "--home", tmpHome], { stdio: "pipe" });
    assert.equal(fs.existsSync(path.join(rt, "installed.json")), false);
    assert.equal(fs.existsSync(path.join(rt, "daemon.mjs")), false);
    assert.equal(fs.readFileSync(path.join(userDir, "custom.css"), "utf8"), "body{color:red}\n");

    if (hostVbs) {
      assert.equal(fs.existsSync(hostVbs), hostVbsExistedBefore, "Sandbox uninstall must never delete host Startup entry");
    }
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("CLI --help succeeds on all 5 scripts and daemon documents --home", () => {
  for (const script of ["install.mjs", "uninstall.mjs", "daemon.mjs", "launch-codex.mjs", "update.mjs"]) {
    const out = execFileSync(process.execPath, [path.join(root, "scripts", script), "--help"], { encoding: "utf8" });
    assert.match(out, /Usage:/);
    if (script === "daemon.mjs") {
      assert.match(out, /--home/);
    }
  }
});

test("daemon rejects invalid --port and never imports node:sqlite", () => {
  const daemonSrc = fs.readFileSync(path.join(root, "scripts", "daemon.mjs"), "utf8");
  assert.equal(/node:sqlite|DatabaseSync/.test(daemonSrc), false);
  assert.throws(() => {
    execFileSync(process.execPath, [path.join(root, "scripts", "daemon.mjs"), "--once", "--port", "80"], { stdio: "pipe" });
  });
  assert.throws(() => {
    execFileSync(process.execPath, [path.join(root, "scripts", "daemon.mjs"), "--once", "--port", "NaN"], { stdio: "pipe" });
  });
});

test("daemon --once injects Codex page only, ignores 127.0.0.1 and detached-window.html, and --cleanup cleans cleanly", async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-cdp-"));
  const { server, evals } = createMockCdpServer((port) => [
    {
      type: "page",
      url: "app://-/index.html",
      webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/codex-main`
    },
    {
      type: "page",
      url: "http://127.0.0.1:5173/",
      webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/local-dev`
    },
    {
      type: "page",
      url: "app://-/detached-window.html",
      webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/detached`
    }
  ]);

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  try {
    execFileSync(process.execPath, [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--port", String(port)], {
      stdio: "pipe"
    });
    const { stdout: outInject } = await execFileAsync(
      process.execPath,
      [path.join(root, "scripts", "daemon.mjs"), "--once", "--home", tmpHome, "--port", String(port)],
      { encoding: "utf8" }
    );
    assert.match(outInject, /connected=true,\s*pages=1/);
    assert.ok(evals.some((e) => e.path === "/devtools/page/codex-main" && e.expr.includes("suzhe-codex-graphite-style")));
    assert.equal(
      evals.some((e) => e.path === "/devtools/page/local-dev" || e.path === "/devtools/page/detached"),
      false,
      "Daemon must never inject into 127.0.0.1 dev pages or detached-window.html"
    );

    const { stdout: outClean } = await execFileAsync(
      process.execPath,
      [path.join(root, "scripts", "daemon.mjs"), "--cleanup", "--home", tmpHome, "--port", String(port)],
      { encoding: "utf8" }
    );
    assert.match(outClean, /connected=true,\s*pages=1/);
    assert.ok(evals.some((e) => e.expr.includes("cleaned: true")));
  } finally {
    server.close();
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("daemon --once handles customCss=false and enabled=false without injecting CSS or erroring", async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-cfg-"));
  const { server, evals } = createMockCdpServer((port) => [
    {
      type: "page",
      url: "app://-/index.html",
      webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/codex-main`
    }
  ]);

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  try {
    execFileSync(process.execPath, [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--port", String(port)], {
      stdio: "pipe"
    });
    const cfgPath = path.join(tmpHome, ".codex", "suzhe-graphite", "user", "config.json");
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    cfg.modules.customCss = false;
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n", "utf8");

    await execFileAsync(
      process.execPath,
      [path.join(root, "scripts", "daemon.mjs"), "--once", "--home", tmpHome, "--port", String(port)],
      { encoding: "utf8" }
    );
    const injectExpr = evals.find((e) => e.expr.includes("__suzheCodexGraphiteJsRev"));
    assert.ok(injectExpr, "customCss=false injection must stamp JS rev sentinel to avoid reload loops");

    evals.length = 0;
    cfg.enabled = false;
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n", "utf8");
    await execFileAsync(
      process.execPath,
      [path.join(root, "scripts", "daemon.mjs"), "--once", "--home", tmpHome, "--port", String(port)],
      { encoding: "utf8" }
    );
    assert.ok(evals.some((e) => e.expr.includes("cleaned: true")));
  } finally {
    server.close();
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("daemon --keep-alive writes daemon.pid and terminates cleanly", async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-ka-"));
  const { server } = createMockCdpServer((port) => [
    {
      type: "page",
      url: "app://-/index.html",
      webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/codex-main`
    }
  ]);

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  let child = null;
  try {
    execFileSync(process.execPath, [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--port", String(port)], {
      stdio: "pipe"
    });
    const pidFile = path.join(tmpHome, ".codex", "suzhe-graphite", "daemon.pid");
    child = spawn(
      process.execPath,
      [path.join(root, "scripts", "daemon.mjs"), "--keep-alive", "--home", tmpHome, "--port", String(port)],
      { stdio: "ignore" }
    );
    const deadline = Date.now() + 5000;
    let recordedPid = 0;
    while (Date.now() < deadline) {
      if (fs.existsSync(pidFile)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(pidFile, "utf8"));
          recordedPid = Number(parsed && parsed.pid);
        } catch {
          recordedPid = Number(fs.readFileSync(pidFile, "utf8").trim());
        }
        if (recordedPid === child.pid) break;
      }
      await new Promise((r) => setTimeout(r, 60));
    }
    assert.equal(recordedPid, child.pid, "daemon --keep-alive must record its own PID");
    child.kill();
    await new Promise((resolve) => {
      child.once("exit", resolve);
      setTimeout(resolve, 2000);
    });
    child = null;
  } finally {
    if (child && !child.killed) {
      try {
        child.kill("SIGKILL");
      } catch {}
    }
    server.close();
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("launch-codex rejects invalid --port, missing --exe, and non-Codex CDP port conflicts", async () => {
  assert.throws(() => {
    execFileSync(process.execPath, [path.join(root, "scripts", "launch-codex.mjs"), "--port", "99999"], { stdio: "pipe" });
  });
  assert.throws(() => {
    execFileSync(
      process.execPath,
      [path.join(root, "scripts", "launch-codex.mjs"), "--exe", path.join(os.tmpdir(), "nonexistent-codex-bin-99999.exe")],
      { stdio: "pipe" }
    );
  });

  const conflictServer = http.createServer((req, res) => {
    if (req.url === "/json/list") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify([{ type: "page", url: "https://example.com/" }]));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((resolve) => conflictServer.listen(0, "127.0.0.1", resolve));
  const conflictPort = conflictServer.address().port;

  try {
    let failed = false;
    let stderr = "";
    try {
      await execFileAsync(
        process.execPath,
        [path.join(root, "scripts", "launch-codex.mjs"), "--port", String(conflictPort)],
        { encoding: "utf8" }
      );
    } catch (err) {
      failed = true;
      stderr = String(err.stderr || err.message || "");
    }
    assert.equal(failed, true, "launch-codex must fail when target CDP port belongs to a non-Codex app");
    assert.match(stderr, /non-Codex/i);
  } finally {
    conflictServer.close();
  }
});

test("update.mjs --check --json works against loopback mock GitHub Releases API and rejects unsafe hosts", async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-upd-"));
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        tag_name: "v9.9.9",
        html_url: "https://github.com/suzhe-ai/suzhe-graphite-codex/releases/tag/v9.9.9",
        published_at: "2026-12-13T00:00:00Z"
      })
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  try {
    const { stdout: out } = await execFileAsync(
      process.execPath,
      [
        path.join(root, "scripts", "update.mjs"),
        "--check",
        "--json",
        "--home",
        tmpHome,
        "--api-url",
        `http://127.0.0.1:${port}/latest`
      ],
      { encoding: "utf8" }
    );
    const parsed = JSON.parse(out);
    assert.equal(parsed.latest, "9.9.9");
    assert.equal(parsed.updateAvailable, true);

    let rejected = false;
    try {
      await execFileAsync(
        process.execPath,
        [path.join(root, "scripts", "update.mjs"), "--check", "--api-url", "https://evil.example.com/latest"],
        { encoding: "utf8" }
      );
    } catch {
      rejected = true;
    }
    assert.equal(rejected, true, "update.mjs must reject non-allowlisted hosts");
  } finally {
    server.close();
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("update.mjs full ZIP download, SHA-256 verification, dry-run, sandbox install, and tampered hash rejection", async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-upd-e2e-"));
  const cssBuf = fs.readFileSync(path.join(root, "theme", "custom.css"));
  const jsBuf = fs.readFileSync(path.join(root, "theme", "custom.js"));
  const cfgBuf = fs.readFileSync(path.join(root, "theme", "config.recommended.json"));
  const pkgBuf = fs.readFileSync(path.join(root, "package.json"));
  const instBuf = fs.readFileSync(path.join(root, "scripts", "install.mjs"));
  const uninstBuf = fs.readFileSync(path.join(root, "scripts", "uninstall.mjs"));
  const daemonBuf = fs.readFileSync(path.join(root, "scripts", "daemon.mjs"));
  const launchBuf = fs.readFileSync(path.join(root, "scripts", "launch-codex.mjs"));

  const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
  const validZip = makeStoreZip([
    ["pkg-root/package.json", pkgBuf],
    ["pkg-root/theme/custom.css", cssBuf],
    ["pkg-root/theme/custom.js", jsBuf],
    ["pkg-root/theme/config.recommended.json", cfgBuf],
    ["pkg-root/scripts/install.mjs", instBuf],
    ["pkg-root/scripts/uninstall.mjs", uninstBuf],
    ["pkg-root/scripts/daemon.mjs", daemonBuf],
    ["pkg-root/scripts/launch-codex.mjs", launchBuf]
  ]);
  const tamperedZip = makeStoreZip([
    ["pkg-root/package.json", pkgBuf],
    ["pkg-root/theme/custom.css", Buffer.from("body{background:red}\n", "utf8")],
    ["pkg-root/theme/custom.js", jsBuf],
    ["pkg-root/theme/config.recommended.json", cfgBuf],
    ["pkg-root/scripts/install.mjs", instBuf],
    ["pkg-root/scripts/uninstall.mjs", uninstBuf],
    ["pkg-root/scripts/daemon.mjs", daemonBuf],
    ["pkg-root/scripts/launch-codex.mjs", launchBuf]
  ]);

  let serveTampered = false;
  const server = http.createServer((req, res) => {
    const port = server.address().port;
    if (req.url === "/latest") {
      const body = [
        "| File | Bytes | SHA-256 |",
        "| --- | ---: | --- |",
        `| \`theme/custom.css\` | ${cssBuf.length} | \`${sha(cssBuf)}\` |`,
        `| \`theme/custom.js\` | ${jsBuf.length} | \`${sha(jsBuf)}\` |`
      ].join("\n");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          tag_name: "v9.9.9",
          html_url: "https://github.com/suzhe-ai/suzhe-graphite-codex/releases/tag/v9.9.9",
          zipball_url: `http://127.0.0.1:${port}/bundle.zip`,
          body
        })
      );
      return;
    }
    if (req.url === "/bundle.zip") {
      const z = serveTampered ? tamperedZip : validZip;
      res.writeHead(200, { "Content-Type": "application/zip", "Content-Length": String(z.length) });
      res.end(z);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  try {
    const { stdout: dryOut } = await execFileAsync(
      process.execPath,
      [
        path.join(root, "scripts", "update.mjs"),
        "--dry-run",
        "--home",
        tmpHome,
        "--port",
        "9445",
        "--no-shortcuts",
        "--no-autostart",
        "--api-url",
        `http://127.0.0.1:${port}/latest`
      ],
      { encoding: "utf8" }
    );
    assert.match(dryOut, /Verified SHA-256 checksums for 2 artifact/);
    assert.equal(fs.existsSync(path.join(tmpHome, ".codex")), false, "update --dry-run must perform zero disk writes");

    const { stdout: applyOut } = await execFileAsync(
      process.execPath,
      [
        path.join(root, "scripts", "update.mjs"),
        "--home",
        tmpHome,
        "--port",
        "9445",
        "--no-shortcuts",
        "--no-autostart",
        "--api-url",
        `http://127.0.0.1:${port}/latest`
      ],
      { encoding: "utf8" }
    );
    assert.match(applyOut, /Verified SHA-256 checksums for 2 artifact/);
    const installedCfg = JSON.parse(
      fs.readFileSync(path.join(tmpHome, ".codex", "suzhe-graphite", "user", "config.json"), "utf8")
    );
    assert.equal(installedCfg.cdpPort, 9445, "update.mjs must forward --port to installer");

    serveTampered = true;
    let rejectedTampered = false;
    try {
      await execFileAsync(
        process.execPath,
        [
          path.join(root, "scripts", "update.mjs"),
          "--force",
          "--home",
          tmpHome,
          "--no-shortcuts",
          "--no-autostart",
          "--api-url",
          `http://127.0.0.1:${port}/latest`
        ],
        { encoding: "utf8" }
      );
    } catch (err) {
      rejectedTampered = true;
      assert.match(String(err.stderr || err.message || ""), /Checksum mismatch/i);
    }
    assert.equal(rejectedTampered, true, "update.mjs must abort on tampered SHA-256");
  } finally {
    server.close();
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("uninstall --backup restores a specific timestamped snapshot cleanly", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-bak-"));
  try {
    const rt = path.join(tmpHome, ".codex", "suzhe-graphite");
    const userDir = path.join(rt, "user");
    const customBak = path.join(rt, "backups", "manual-snapshot");
    fs.mkdirSync(customBak, { recursive: true });
    fs.writeFileSync(path.join(customBak, "custom.css"), "body{background:#123456}\n", "utf8");
    fs.writeFileSync(
      path.join(customBak, "manifest.json"),
      JSON.stringify({ backedUp: ["custom.css"] }, null, 2) + "\n",
      "utf8"
    );

    execFileSync(process.execPath, [path.join(root, "scripts", "install.mjs"), "--home", tmpHome], { stdio: "pipe" });
    execFileSync(
      process.execPath,
      [path.join(root, "scripts", "uninstall.mjs"), "--home", tmpHome, "--backup", customBak],
      { stdio: "pipe" }
    );
    assert.equal(fs.readFileSync(path.join(userDir, "custom.css"), "utf8"), "body{background:#123456}\n");
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("update.mjs rejects archives with path-traversal entries or missing installer", async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-zipslip-"));
  const badZip = makeStoreZip([["../escape.txt", "evil"]]);
  const server = http.createServer((req, res) => {
    const port = server.address().port;
    if (req.url === "/latest") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          tag_name: "v9.9.9",
          html_url: "https://github.com/suzhe-ai/suzhe-graphite-codex/releases/tag/v9.9.9",
          zipball_url: `http://127.0.0.1:${port}/bad.zip`,
          body: ""
        })
      );
      return;
    }
    if (req.url === "/bad.zip") {
      res.writeHead(200, { "Content-Type": "application/zip" });
      res.end(badZip);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  try {
    let rejected = false;
    try {
      await execFileAsync(
        process.execPath,
        [
          path.join(root, "scripts", "update.mjs"),
          "--home",
          tmpHome,
          "--no-shortcuts",
          "--no-autostart",
          "--api-url",
          `http://127.0.0.1:${port}/latest`
        ],
        { encoding: "utf8" }
      );
    } catch {
      rejected = true;
    }
    assert.equal(rejected, true, "update.mjs must reject unsafe/traversal archives");
    assert.equal(fs.existsSync(path.join(tmpHome, "escape.txt")), false);
  } finally {
    server.close();
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("install.mjs enables autoAdopt by default and configures --restart on Windows silent launcher", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-autoadopt-"));
  try {
    execFileSync(
      process.execPath,
      [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--no-shortcuts", "--no-autostart"],
      { stdio: "pipe" }
    );
    const cfg = JSON.parse(fs.readFileSync(path.join(tmpHome, ".codex", "suzhe-graphite", "user", "config.json"), "utf8"));
    assert.equal(cfg.enabled, true);
    assert.equal(cfg.autoAdopt, true);
    if (process.platform === "win32") {
      const vbsPath = path.join(tmpHome, ".codex", "suzhe-graphite", "launch-codex-silent.vbs");
      const vbsText = fs.readFileSync(vbsPath).slice(2).toString("utf16le");
      assert.match(vbsText, /--restart/);
    }
    const helpOut = execFileSync(process.execPath, [path.join(root, "scripts", "daemon.mjs"), "--help"], {
      encoding: "utf8"
    });
    assert.match(helpOut, /--no-auto-adopt/);
    for (const scriptName of ["install.mjs", "launch-codex.mjs", "daemon.mjs"]) {
      const src = fs.readFileSync(path.join(root, "scripts", scriptName), "utf8");
      assert.match(src, /--user-data-dir/, `${scriptName} must unify official Codex user-data-dir when launching MSIX alias`);
    }
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("default install leaves existing ~/.codex/AGENTS.md completely untouched across install, reinstall, and uninstall", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-prompt-safe-"));
  try {
    const codexDir = path.join(tmpHome, ".codex");
    const agentsPath = path.join(codexDir, "AGENTS.md");
    const customContent = "# My Personal Codex Rules\n\n- Keep my custom rules 100% intact.\n";
    fs.mkdirSync(codexDir, { recursive: true });
    fs.writeFileSync(agentsPath, customContent, "utf8");

    execFileSync(
      process.execPath,
      [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--no-shortcuts", "--no-autostart"],
      { stdio: "pipe" }
    );
    assert.equal(fs.readFileSync(agentsPath, "utf8"), customContent);

    execFileSync(process.execPath, [path.join(root, "scripts", "uninstall.mjs"), "--home", tmpHome], { stdio: "pipe" });
    assert.equal(fs.existsSync(agentsPath), true);
    assert.equal(fs.readFileSync(agentsPath, "utf8"), customContent);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("opt-in --with-prompt (zh & en) backs up existing AGENTS.md, --skip-prompt overrides, and uninstall restores byte-for-byte", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-prompt-optin-"));
  try {
    const codexDir = path.join(tmpHome, ".codex");
    const agentsPath = path.join(codexDir, "AGENTS.md");
    const originalBytes = Buffer.from("# Existing AGENTS\n\nCustom user rule line 1.\n", "utf8");
    fs.mkdirSync(codexDir, { recursive: true });
    fs.writeFileSync(agentsPath, originalBytes);

    execFileSync(
      process.execPath,
      [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--with-prompt", "--skip-prompt"],
      { stdio: "pipe" }
    );
    assert.equal(Buffer.compare(fs.readFileSync(agentsPath), originalBytes), 0, "--skip-prompt must take precedence over --with-prompt");

    execFileSync(
      process.execPath,
      [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--with-prompt"],
      { stdio: "pipe" }
    );
    const zhExpected = fs.readFileSync(path.join(root, "prompts", "AGENTS.md"), "utf8");
    assert.equal(fs.readFileSync(agentsPath, "utf8"), zhExpected);

    execFileSync(
      process.execPath,
      [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--with-prompt", "--prompt-lang", "en"],
      { stdio: "pipe" }
    );
    const enExpected = fs.readFileSync(path.join(root, "prompts", "AGENTS.en.md"), "utf8");
    assert.equal(fs.readFileSync(agentsPath, "utf8"), enExpected);

    execFileSync(
      process.execPath,
      [path.join(root, "scripts", "install.mjs"), "--home", tmpHome],
      { stdio: "pipe" }
    );

    execFileSync(process.execPath, [path.join(root, "scripts", "uninstall.mjs"), "--home", tmpHome], { stdio: "pipe" });
    assert.equal(Buffer.compare(fs.readFileSync(agentsPath), originalBytes), 0, "uninstall must restore original AGENTS.md byte-for-byte");
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("opt-in --with-prompt on clean home installs AGENTS.md and uninstall removes it cleanly", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-prompt-clean-"));
  try {
    const agentsPath = path.join(tmpHome, ".codex", "AGENTS.md");
    assert.equal(fs.existsSync(agentsPath), false);

    execFileSync(
      process.execPath,
      [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--with-prompt"],
      { stdio: "pipe" }
    );
    assert.equal(fs.existsSync(agentsPath), true);

    execFileSync(process.execPath, [path.join(root, "scripts", "uninstall.mjs"), "--home", tmpHome], { stdio: "pipe" });
    assert.equal(fs.existsSync(agentsPath), false, "uninstall must remove AGENTS.md when none existed prior to --with-prompt");
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("launch-codex --dry-run resolves proxyArgs from config.json into HTTP/HTTPS/ALL_PROXY and loopback NO_PROXY", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-launch-dry-"));
  try {
    const userDir = path.join(tmpHome, ".codex", "suzhe-graphite", "user");
    fs.mkdirSync(userDir, { recursive: true });
    fs.writeFileSync(
      path.join(userDir, "config.json"),
      JSON.stringify(
        {
          enabled: true,
          cdpPort: 9446,
          proxyArgs: ["--proxy-server=http://127.0.0.1:10793", "--proxy-bypass-list=<local>;*.internal"]
        },
        null,
        2
      ) + "\n",
      "utf8"
    );
    const out = execFileSync(
      process.execPath,
      [path.join(root, "scripts", "launch-codex.mjs"), "--home", tmpHome, "--dry-run"],
      { encoding: "utf8" }
    );
    const parsed = JSON.parse(out);
    assert.equal(parsed.cdpPort, 9446);
    assert.equal(parsed.proxyEnv.HTTP_PROXY, "http://127.0.0.1:10793");
    assert.equal(parsed.proxyEnv.HTTPS_PROXY, "http://127.0.0.1:10793");
    assert.equal(parsed.proxyEnv.ALL_PROXY, "http://127.0.0.1:10793");
    assert.match(parsed.proxyEnv.NO_PROXY, /127\.0\.0\.1/);
    assert.match(parsed.proxyEnv.NO_PROXY, /localhost/);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("update.mjs forwards --with-prompt --prompt-lang en and verifies prompts/ SHA-256 checksums", async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-upd-prompt-"));
  const cssBuf = fs.readFileSync(path.join(root, "theme", "custom.css"));
  const jsBuf = fs.readFileSync(path.join(root, "theme", "custom.js"));
  const cfgBuf = fs.readFileSync(path.join(root, "theme", "config.recommended.json"));
  const pkgBuf = fs.readFileSync(path.join(root, "package.json"));
  const instBuf = fs.readFileSync(path.join(root, "scripts", "install.mjs"));
  const uninstBuf = fs.readFileSync(path.join(root, "scripts", "uninstall.mjs"));
  const daemonBuf = fs.readFileSync(path.join(root, "scripts", "daemon.mjs"));
  const launchBuf = fs.readFileSync(path.join(root, "scripts", "launch-codex.mjs"));
  const promptZhBuf = fs.readFileSync(path.join(root, "prompts", "AGENTS.md"));
  const promptEnBuf = fs.readFileSync(path.join(root, "prompts", "AGENTS.en.md"));

  const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
  const validZip = makeStoreZip([
    ["pkg-root/package.json", pkgBuf],
    ["pkg-root/theme/custom.css", cssBuf],
    ["pkg-root/theme/custom.js", jsBuf],
    ["pkg-root/theme/config.recommended.json", cfgBuf],
    ["pkg-root/prompts/AGENTS.md", promptZhBuf],
    ["pkg-root/prompts/AGENTS.en.md", promptEnBuf],
    ["pkg-root/scripts/install.mjs", instBuf],
    ["pkg-root/scripts/uninstall.mjs", uninstBuf],
    ["pkg-root/scripts/daemon.mjs", daemonBuf],
    ["pkg-root/scripts/launch-codex.mjs", launchBuf]
  ]);

  const server = http.createServer((req, res) => {
    const port = server.address().port;
    if (req.url === "/latest") {
      const body = [
        "| File | Bytes | SHA-256 |",
        "| --- | ---: | --- |",
        `| \`theme/custom.css\` | ${cssBuf.length} | \`${sha(cssBuf)}\` |`,
        `| \`prompts/AGENTS.en.md\` | ${promptEnBuf.length} | \`${sha(promptEnBuf)}\` |`
      ].join("\n");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          tag_name: "v9.9.9",
          html_url: "https://github.com/suzhe-ai/suzhe-graphite-codex/releases/tag/v9.9.9",
          zipball_url: `http://127.0.0.1:${port}/bundle.zip`,
          body
        })
      );
      return;
    }
    if (req.url === "/bundle.zip") {
      res.writeHead(200, { "Content-Type": "application/zip", "Content-Length": String(validZip.length) });
      res.end(validZip);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  try {
    const { stdout } = await execFileAsync(
      process.execPath,
      [
        path.join(root, "scripts", "update.mjs"),
        "--home",
        tmpHome,
        "--with-prompt",
        "--prompt-lang",
        "en",
        "--no-shortcuts",
        "--no-autostart",
        "--api-url",
        `http://127.0.0.1:${port}/latest`
      ],
      { encoding: "utf8" }
    );
    assert.match(stdout, /Verified SHA-256 checksums for 2 artifact/);
    const installedPrompt = fs.readFileSync(path.join(tmpHome, ".codex", "AGENTS.md"), "utf8");
    assert.equal(installedPrompt, promptEnBuf.toString("utf8"));
  } finally {
    server.close();
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("daemon stays crash-guarded, polls bare Codex fallback, and install writes hidden daemon-silent.vbs", () => {
  const daemonSrc = fs.readFileSync(path.join(root, "scripts", "daemon.mjs"), "utf8");
  const installSrc = fs.readFileSync(path.join(root, "scripts", "install.mjs"), "utf8");
  const uninstallSrc = fs.readFileSync(path.join(root, "scripts", "uninstall.mjs"), "utf8");
  const launchSrc = fs.readFileSync(path.join(root, "scripts", "launch-codex.mjs"), "utf8");

  assert.match(daemonSrc, /process\.on\("uncaughtException"/);
  assert.match(daemonSrc, /process\.on\("unhandledRejection"/);
  assert.match(daemonSrc, /hasCodexProcessWinFast/);
  assert.match(daemonSrc, /await maybeAdoptBareCodex\("poll"\)/);
  assert.match(daemonSrc, /CDX_DAEMON_START_EPOCH/);
  assert.match(daemonSrc, /if \(fastAttachPromise\) return fastAttachPromise;/);
  assert.match(daemonSrc, /circuitBreakerUntil = 0;/);
  assert.match(installSrc, /daemon-silent\.vbs/);
  assert.match(uninstallSrc, /daemon-silent\.vbs/);
  assert.match(launchSrc, /daemon-silent\.vbs/);

  if (process.platform === "win32") {
    const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-silent-vbs-"));
    try {
      execFileSync(
        process.execPath,
        [path.join(root, "scripts", "install.mjs"), "--home", tmpHome, "--no-shortcuts", "--no-autostart", "--port", "9449"],
        { stdio: "pipe" }
      );
      const silentVbsPath = path.join(tmpHome, ".codex", "suzhe-graphite", "daemon-silent.vbs");
      assert.equal(fs.existsSync(silentVbsPath), true, "daemon-silent.vbs must be created even with --no-autostart");
      const raw = fs.readFileSync(silentVbsPath);
      assert.equal(raw[0], 0xff);
      assert.equal(raw[1], 0xfe);
      const decoded = raw.subarray(2).toString("utf16le");
      assert.match(decoded, /daemon\.mjs"" --keep-alive --quiet --port 9449", 0, False/);

      execFileSync(process.execPath, [path.join(root, "scripts", "uninstall.mjs"), "--home", tmpHome], { stdio: "pipe" });
      assert.equal(fs.existsSync(silentVbsPath), false, "uninstall must remove daemon-silent.vbs");
    } finally {
      fs.rmSync(tmpHome, { recursive: true, force: true });
    }
  }
});
