#!/usr/bin/env node

/**
 * Minimal CLI runner for Tabloid programs.
 *
 * Usage:
 *   node run-tabloid.js path/to/program.tabl
 *
 * The runner wires Tabloid's `YOU WON'T WANT TO MISS` output to stdout,
 * and `LATEST NEWS ON` prompts to stdin/stdout synchronously.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

function usageAndExit() {
    console.error('Usage: node run-tabloid.js <path-to-program>');
    process.exit(1);
}

if (process.argv.length < 3) {
    usageAndExit();
}

const progPath = path.resolve(process.argv[2]);
if (!fs.existsSync(progPath) || !fs.statSync(progPath).isFile()) {
    console.error(`Program not found: ${progPath}`);
    process.exit(1);
}

const langSource = fs.readFileSync(path.join(__dirname, 'static/js/lang.js'), 'utf8');
const programSource = fs.readFileSync(progPath, 'utf8');

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(
    `${langSource}
    this.tokenize = tokenize;
    this.Parser = Parser;
    this.Environment = Environment;
`,
    sandbox
);

function createLineReader() {
    let buffer = '';
    return function readLine(promptText) {
        if (promptText) {
            process.stdout.write(promptText);
            if (!promptText.trim().endsWith(':')) {
                process.stdout.write(' ');
            }
        }
        while (true) {
            const newlineIndex = buffer.indexOf('\n');
            if (newlineIndex >= 0) {
                const line = buffer.slice(0, newlineIndex);
                buffer = buffer.slice(newlineIndex + 1);
                return line.replace(/\r$/, '');
            }
            const chunk = Buffer.alloc(1024);
            const bytesRead = fs.readSync(0, chunk, 0, chunk.length, null);
            if (bytesRead === 0) {
                const remaining = buffer;
                buffer = '';
                return remaining;
            }
            buffer += chunk.toString('utf8', 0, bytesRead);
        }
    };
}

const readLine = createLineReader();

const env = new sandbox.Environment({
    print: s => {
        let out = s;
        if (out === true) out = 'TOTALLY RIGHT';
        if (out === false) out = 'COMPLETELY WRONG';
        process.stdout.write(out.toString().toUpperCase() + '!\n');
    },
    input: promptText => {
        let message = promptText;
        if (message === true) message = 'TOTALLY RIGHT';
        if (message === false) message = 'COMPLETELY WRONG';
        return readLine(message.toString());
    },
});

try {
    const tokens = sandbox.tokenize(programSource);
    const nodes = new sandbox.Parser(tokens).parse();
    env.run(nodes);
} catch (err) {
    console.error(err instanceof Error ? err.stack || err.message : err);
    process.exit(1);
}
