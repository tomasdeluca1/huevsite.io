import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { assertPublicHttpUrl, EgressBlockedError, isPrivateAddress, resolvePublicAddresses, safeFetch } from "./safe-fetch";

test("flags loopback, private, link-local, metadata and mapped addresses", () => {
  for (const ip of [
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254",
    "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fc00::1",
    "fd12:3456::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:169.254.169.254", "64:ff9b::a9fe:a9fe",
    "2002:7f00:1::", "ff02::1", "not-an-ip",
  ]) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
});

test("allows public addresses", () => {
  for (const ip of ["8.8.8.8", "76.76.21.21", "172.15.0.1", "172.32.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
    assert.equal(isPrivateAddress(ip), false, ip);
  }
});

test("rejects non-web URLs before any lookup", () => {
  for (const url of [
    "file:///etc/passwd", "ftp://example.com", "http://localhost/", "http://api.localhost/", "http://foo.internal/",
    "http://127.0.0.1/", "http://[::1]/", "http://0x7f000001/", "http://2130706433/", "http://169.254.169.254/latest",
    "http://user:pass@example.com/", "http://example.com:6379/", "http://intranet/",
  ]) {
    assert.throws(() => assertPublicHttpUrl(url), EgressBlockedError, url);
  }
  assert.equal(assertPublicHttpUrl("https://huevsite.io/x").hostname, "huevsite.io");
});

test("rejects hostnames that resolve to any private address", async () => {
  const lookup = async () => [{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.5", family: 4 }];
  await assert.rejects(resolvePublicAddresses("rebind.example", lookup), EgressBlockedError);
  const ok = async () => [{ address: "93.184.216.34", family: 4 }];
  assert.deepEqual(await resolvePublicAddresses("example.com", ok), [{ address: "93.184.216.34", family: 4 }]);
});

test("never connects to a local server", async () => {
  let hits = 0;
  const server = http.createServer((_req, res) => {
    hits++;
    res.end("secret");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  try {
    await assert.rejects(safeFetch(`http://127.0.0.1:${port}/`), EgressBlockedError);
    await assert.rejects(safeFetch(`http://127.0.0.1/`), EgressBlockedError);
    assert.equal(hits, 0);
  } finally {
    server.close();
  }
});
