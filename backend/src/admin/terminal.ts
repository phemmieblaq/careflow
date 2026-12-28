import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { stdin, stdout } from "node:process";
export function prompts() {
  let hidden = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!hidden) stdout.write(chunk);
      done();
    },
  });
  const terminal = createInterface({
    input: stdin,
    output,
    terminal: true,
    historySize: 0,
  });
  terminal.on("SIGINT", () => terminal.close());
  async function secret(prompt: string) {
    stdout.write(prompt);
    hidden = true;
    try {
      return await terminal.question("");
    } finally {
      hidden = false;
      stdout.write("\n");
    }
  }
  return { terminal, secret };
}
