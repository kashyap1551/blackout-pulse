// Tests never call the network (CLAUDE.md). Any fetch in a test fails loudly.
globalThis.fetch = () => {
  throw new Error('Tests must not call the network');
};
