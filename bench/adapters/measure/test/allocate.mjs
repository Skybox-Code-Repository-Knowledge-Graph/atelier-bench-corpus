// Stands in for a tool in memory.test.mjs. It holds `megabytes` of touched memory, starts a child that
// does the same, and through a short-lived launcher a daemon that does too: detached, and no longer
// anyone's descendant. "ready" is printed when all three hold their memory.

import { spawn } from "node:child_process";
import process from "node:process";

const [role, megabytes] = process.argv.slice(2);
const start = (next, options) => spawn(process.execPath, [import.meta.filename, next, megabytes], options);

if (role === "launcher") {
    start("daemon", { detached: true, stdio: ["ignore", "inherit", "ignore"] }).unref();
} else {
    const held = Buffer.alloc(Number(megabytes) * 2 ** 20, 1);
    process.stdout.write(`${role} ${process.pid}\n`);
    if (role === "tool") {
        start("child", { stdio: ["ignore", "inherit", "ignore"] });
        start("launcher", { stdio: ["ignore", "inherit", "ignore"] });
    }
    setTimeout(() => process.exit(held[0] === 1 ? 0 : 1), 3000);
}
