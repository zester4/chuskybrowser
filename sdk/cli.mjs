#!/usr/bin/env node
// cb: a command line for the chuskybrowser API. Wraps the SDK in this folder.
//
//   export CHUSKYBROWSER_API_KEY=cb_live_...      (or put it in .env)
//   cb open https://example.com --user alice --session task-1
//
// Every command needs CHUSKYBROWSER_API_KEY and --user (the end user's id).
// Output is JSON, so you can pipe it into jq or another script.
// The API key is never printed.
import { readFileSync, writeFileSync } from 'node:fs';
import { ChuskyClient } from './chusky-client.mjs';

const USAGE = `cb -- command line for the chuskybrowser API

Set CHUSKYBROWSER_API_KEY (in .env or your environment). Every command needs --user <id>.

Tabs
  cb open <url> --user U [--session S] [--trace]
  cb navigate <tabId> <url> --user U
  cb state <tabId> --user U
  cb snapshot <tabId> --user U
  cb screenshot <tabId> --user U --out page.png
  cb click <tabId> --user U (--ref e1 | --selector "css")
  cb type <tabId> --user U (--ref e2 | --selector "css") --text "hello" [--enter]
  cb press <tabId> --user U --key Enter
  cb scroll <tabId> --user U [--direction down] [--amount 300]
  cb close <tabId> --user U
  cb end --user U                      close every tab for this user

Move and go back or forward
  cb back <tabId> --user U
  cb forward <tabId> --user U
  cb refresh <tabId> --user U
  cb activate <tabId> --user U         bring the tab to the front

Read the page
  cb links <tabId> --user U [--offset 0] [--limit 50]
  cb images <tabId> --user U
  cb actionables <tabId> --user U [--limit 200]   clickable elements, with refs
  cb ax <tabId> --user U               accessibility tree, for checking page structure
  cb table-rows <tabId> --user U --table table-0 [--offset 0] [--limit 50]

Act in more ways
  cb mouse-wheel <tabId> --user U (--ref e9 | --x 100 --y 200) [--delta-y 400] [--delta-x 0]
  cb drag <tabId> --user U --from 100,200 --to 300,200 [--steps 20] [--button left]
  cb init-script <tabId> --user U (--script "..." | --file page.js) [--world main]

Sessions and storage
  cb storage-export --user U --out state.json   cookies and storage; keep this file private
  cb storage-import --user U --file origins.json   [{origin, localStorage: [{name, value}]}]


Hand a tab to a person
  cb handoff start <tabId> --user U [--reason "Sign in, then press Done"]
  cb handoff release <tabId> --user U
  cb link <tabId> --user U [--control]  print a live view link (control needs an active handoff)

Other
  cb help
`;

function parse(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[key] = true;
      else { flags[key] = next; i++; }
    } else {
      pos.push(a);
    }
  }
  return { pos, flags };
}

function print(value) {
  console.log(JSON.stringify(value, null, 2));
}

function needUser(flags) {
  if (typeof flags.user !== 'string' || !flags.user.trim()) {
    throw new Error('Pass --user <id>, the end user this command acts for.');
  }
  return flags.user.trim();
}

function parsePoint(value, what) {
  const m = typeof value === 'string' ? value.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/) : null;
  if (!m) throw new Error(`${what} must look like 100,200.`);
  return { x: Number(m[1]), y: Number(m[2]) };
}

function optNumber(value, what) {
  if (value === undefined || value === true) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`${what} must be a number.`);
  return n;
}

function needArg(value, what) {
  if (!value || value === true) throw new Error(`Missing ${what}. Run "cb help" for usage.`);
  return value;
}

async function run() {
  const { pos, flags } = parse(process.argv.slice(2));
  const [cmd, ...args] = pos;
  if (!cmd || cmd === 'help' || cmd === '--help' || flags.help) {
    console.log(USAGE);
    return;
  }

  // The SDK reads CHUSKYBROWSER_API_KEY from .env or the environment and throws a clear error if it is missing.
  const userId = needUser(flags);
  const client = new ChuskyClient({ userId });

  switch (cmd) {
    case 'open': {
      const url = needArg(args[0], 'URL');
      print(await client.openTab({ url, sessionKey: flags.session || 'cli', trace: !!flags.trace }));
      return;
    }
    case 'navigate': {
      const tabId = needArg(args[0], 'tab id');
      const url = needArg(args[1], 'URL');
      print(await client.navigate(tabId, { url }));
      return;
    }
    case 'state':
      print(await client.state(needArg(args[0], 'tab id')));
      return;
    case 'snapshot':
      print(await client.snapshot(needArg(args[0], 'tab id')));
      return;
    case 'screenshot': {
      const tabId = needArg(args[0], 'tab id');
      const out = needArg(flags.out, '--out <file.png>');
      writeFileSync(out, await client.screenshot(tabId));
      print({ saved: out });
      return;
    }
    case 'click': {
      const tabId = needArg(args[0], 'tab id');
      print(await client.click(tabId, { ref: flags.ref, selector: flags.selector }));
      return;
    }
    case 'type': {
      const tabId = needArg(args[0], 'tab id');
      const text = needArg(flags.text, '--text "..."');
      print(await client.type(tabId, { ref: flags.ref, selector: flags.selector, text, pressEnter: !!flags.enter }));
      return;
    }
    case 'press':
      print(await client.press(needArg(args[0], 'tab id'), { key: needArg(flags.key, '--key') }));
      return;
    case 'scroll': {
      const tabId = needArg(args[0], 'tab id');
      const amount = flags.amount ? Number(flags.amount) : undefined;
      print(await client.scroll(tabId, { direction: flags.direction || 'down', amount }));
      return;
    }
    case 'close':
      print(await client.closeTab(needArg(args[0], 'tab id')));
      return;
    case 'end':
      print(await client.endSession());
      return;
    case 'handoff': {
      const action = needArg(args[0], 'start or release');
      const tabId = needArg(args[1], 'tab id');
      if (action === 'start') {
        const handoff = await client.startHandoff(tabId, {
          reason: typeof flags.reason === 'string' ? flags.reason : 'Please complete this step in the live view, then press Done.',
        });
        const viewerUrl = await client.viewerLink(tabId, { control: true });
        print({ handoff, viewerUrl });
        console.error('This link is for this user only. Do not share it.');
        return;
      }
      if (action === 'release') {
        print(await client.release(tabId));
        return;
      }
      throw new Error('Use "cb handoff start <tabId>" or "cb handoff release <tabId>".');
    }
    case 'link': {
      const tabId = needArg(args[0], 'tab id');
      const url = await client.viewerLink(tabId, { control: !!flags.control });
      print({ url });
      console.error('This link is for this user only. Do not share it.');
      return;
    }
    case 'back':
      print(await client.back(needArg(args[0], 'tab id')));
      return;
    case 'forward':
      print(await client.forward(needArg(args[0], 'tab id')));
      return;
    case 'refresh':
      print(await client.refresh(needArg(args[0], 'tab id')));
      return;
    case 'activate':
      print(await client.activate(needArg(args[0], 'tab id')));
      return;
    case 'links':
      print(await client.links(needArg(args[0], 'tab id'), { offset: optNumber(flags.offset, '--offset'), limit: optNumber(flags.limit, '--limit') }));
      return;
    case 'images':
      print(await client.images(needArg(args[0], 'tab id')));
      return;
    case 'actionables':
      print(await client.actionables(needArg(args[0], 'tab id'), { limit: optNumber(flags.limit, '--limit') }));
      return;
    case 'ax':
      print(await client.ax(needArg(args[0], 'tab id')));
      return;
    case 'table-rows': {
      const tabId = needArg(args[0], 'tab id');
      const tableId = needArg(flags.table, '--table <id>, for example table-0');
      print(await client.tableRows(tabId, tableId, { offset: optNumber(flags.offset, '--offset'), limit: optNumber(flags.limit, '--limit') }));
      return;
    }
    case 'mouse-wheel': {
      const tabId = needArg(args[0], 'tab id');
      const point = flags.ref ? {} : { x: optNumber(flags.x, '--x'), y: optNumber(flags.y, '--y') };
      if (!flags.ref && (point.x === undefined || point.y === undefined)) throw new Error('Pass --ref <ref>, or --x and --y.');
      print(await client.mouseWheel(tabId, { ref: typeof flags.ref === 'string' ? flags.ref : undefined, ...point, deltaX: optNumber(flags['delta-x'], '--delta-x'), deltaY: optNumber(flags['delta-y'], '--delta-y') }));
      return;
    }
    case 'drag': {
      const tabId = needArg(args[0], 'tab id');
      const start = parsePoint(needArg(flags.from, '--from x,y'), '--from');
      const end = parsePoint(needArg(flags.to, '--to x,y'), '--to');
      const button = typeof flags.button === 'string' ? flags.button : undefined;
      print(await client.drag(tabId, { start, end, steps: optNumber(flags.steps, '--steps'), button }));
      return;
    }
    case 'init-script': {
      const tabId = needArg(args[0], 'tab id');
      const script = typeof flags.file === 'string' ? readFileSync(flags.file, 'utf8') : needArg(flags.script, '--script "..." or --file <file.js>');
      const world = typeof flags.world === 'string' ? flags.world : undefined;
      print(await client.initScript(tabId, { script, world }));
      return;
    }
    case 'storage-export': {
      const state = await client.exportStorageState();
      if (typeof flags.out === 'string') {
        writeFileSync(flags.out, JSON.stringify(state, null, 2));
        print({ saved: flags.out });
        console.error('This file holds sign-in data. Keep it private.');
        return;
      }
      print(state);
      console.error('This output holds sign-in data. Keep it private.');
      return;
    }
    case 'storage-import': {
      const file = needArg(flags.file, '--file <origins.json>');
      const origins = JSON.parse(readFileSync(file, 'utf8'));
      print(await client.importLocalStorage(origins));
      return;
    }
    default:
      throw new Error(`Unknown command
 "${cmd}". Run "cb help" for usage.`);
  }
}

try {
  await run();
} catch (err) {
  console.error(`FAIL  ${err.message}`);
  process.exitCode = 1;
}
