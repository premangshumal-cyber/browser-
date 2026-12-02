const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Workspace } = require('../out/main/window');
test('reorder, pin, close and restore preserve tab identity and pinned group', () => {
  const w = Object.create(Workspace.prototype);
  Object.assign(w, {
    tabs: [],
    closed: [],
    emit() {},
    select(id) {
      this.active = id;
    },
  });
  const a = w.create('https://a.example/'),
    b = w.create('https://b.example/'),
    c = w.create('https://c.example/');
  w.command('move', { from: c.id, to: a.id });
  assert.deepEqual(
    w.tabs.map((t) => t.id),
    [c.id, a.id, b.id],
  );
  w.command('pin', b.id);
  assert.equal(w.tabs[0].id, b.id);
  w.command('move', { from: b.id, to: c.id });
  assert.equal(w.tabs[0].id, b.id);
  w.close(c.id);
  assert.equal(w.tabs.length, 2);
  w.command('restore');
  assert.equal(w.tab.url, c.url);
  assert.notEqual(w.tab.id, c.id);
});
test('idle discard keeps active, pinned and edited tabs', () => {
  const w = Object.create(Workspace.prototype);
  const wc = {
    isLoading: () => false,
    isCurrentlyAudible: () => false,
    isBeingCaptured: () => false,
    isDevToolsOpened: () => false,
  };
  const tabs = ['active', 'idle', 'edited', 'pinned'].map((id) => ({
    id,
    edited: id === 'edited',
    pinned: id === 'pinned',
    lastUsed: 0,
    view: { webContents: wc },
  }));
  Object.assign(w, {
    tabs,
    active: 'active',
    profile: { read: () => 1 },
    downloads: { live: new Map() },
    dispose(t) {
      t.view = undefined;
    },
    emit() {},
  });
  w.discardIdle(60001);
  assert.deepEqual(
    w.tabs.filter((t) => t.discarded).map((t) => t.id),
    ['idle'],
  );
});

test('manual sleeping releases an eligible renderer and rejects a visible tab', () => {
  const w = Object.create(Workspace.prototype);
  const wc = {
    isLoading: () => false,
    isCurrentlyAudible: () => false,
    isBeingCaptured: () => false,
    isDevToolsOpened: () => false,
  };
  const a = { id: 'a', view: { webContents: wc } },
    b = { id: 'b', view: { webContents: wc } };
  Object.assign(w, {
    tabs: [a, b],
    active: 'a',
    split: [],
    downloads: { live: new Map() },
    emit() {},
    dispose(t) {
      t.view = undefined;
    },
  });
  assert.throws(() => w.command('sleepTab', 'a'), /Visible/);
  w.command('sleepTab', 'b');
  assert.equal(b.view, undefined);
  assert.equal(b.discarded, true);
});
