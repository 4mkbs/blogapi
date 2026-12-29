import assert from "node:assert/strict";
import { createServer } from "node:net";
import { test } from "node:test";
import { sendMail } from "../services/mailer.js";

test("email goes out through the SMTP server in SMTP_URL", async (t) => {
  const lines = [];
  const server = createServer((socket) => {
    let inData = false;
    socket.write("220 test\r\n");
    socket.on("data", (chunk) => {
      for (const line of chunk.toString().split("\r\n").filter(Boolean)) {
        lines.push(line);
        if (inData) {
          if (line !== ".") continue;
          inData = false;
          socket.write("250 ok\r\n");
        } else if (line.startsWith("EHLO")) socket.write("250-test\r\n250 AUTH PLAIN\r\n");
        else if (line.startsWith("AUTH")) socket.write("235 ok\r\n");
        else if (line === "DATA") {
          inData = true;
          socket.write("354 go\r\n");
        } else socket.write("250 ok\r\n");
      }
    });
    socket.on("error", () => {});
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  process.env.SMTP_URL = `smtp://login%40smtp.example:key@127.0.0.1:${port}`;
  process.env.MAIL_FROM = "mkbs.media <me@example.com>";
  t.after(() => {
    delete process.env.SMTP_URL;
    delete process.env.MAIL_FROM;
    server.close();
  });

  await sendMail({ to: "reader@example.com", subject: "বিষয়", text: "লেখা" });
  const auth = lines.find((line) => line.startsWith("AUTH PLAIN ")).split(" ")[2];
  assert.equal(Buffer.from(auth, "base64").toString(), "\0login@smtp.example\0key");
  assert.ok(lines.includes("MAIL FROM:<me@example.com>"));
  assert.ok(lines.includes("RCPT TO:<reader@example.com>"));
  assert.ok(lines.some((line) => line === 'From: "mkbs.media" <me@example.com>' || line === "From: mkbs.media <me@example.com>"));
});
