/** History of previously displayed modal views, with the current view held separately. */
export function createModalHistory() {
  let current = null;
  const previous = [];
  return {
    get current() { return current; },
    get depth() { return current === null ? 0 : previous.length + 1; },
    get keys() { return [...previous.map(entry => entry.key), ...(current === null ? [] : [current])]; },
    reset() { previous.length = 0; current = null; },
    navigate(key, snapshot) {
      if (current === key) return 'refresh';
      const index = previous.findIndex(entry => entry.key === key);
      if (index >= 0) { previous.splice(index); current = key; return 'return'; }
      if (current !== null) previous.push({ key: current, ...snapshot });
      current = key;
      return 'push';
    },
    back() {
      const entry = previous.pop();
      if (!entry) return null;
      current = entry.key;
      return entry;
    }
  };
}
