#!/usr/bin/env -S npx tsx
import { runPreflight } from './preflight.js';
import { startRepl } from './repl.js';

await runPreflight();
await startRepl();
