'use strict';

function createIndex(scan, now = Date.now) {
  let labels;
  let pending;
  let lastAttempt = -Infinity;
  let stale = false;

  function refresh() {
    if (!pending) {
      stale = false;
      lastAttempt = now();
      pending = scan().then(next => {
        labels = next;
        return labels;
      }).finally(() => { pending = undefined; });
    }
    return pending;
  }

  return {
    refresh,
    onFocus() {
      if (now() - lastAttempt >= 5000) stale = true;
    },
    get() {
      if (!labels) return refresh();
      if (!pending && (stale || now() - lastAttempt >= 30000)) {
        return refresh().catch(error => {
          console.warn('Skills Autocomplete', error);
          return labels;
        });
      }
      return labels;
    },
  };
}

module.exports = { createIndex };
