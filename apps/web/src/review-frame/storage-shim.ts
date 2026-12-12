/**
 * Script text for the opaque artifact: its sandbox has no origin, so a bare
 * read of `localStorage` or `sessionStorage` throws a SecurityError that stops
 * whatever script touched it (a theme toggle, a remembered tab). Where the
 * browser refuses, each is replaced by an in-memory store with the same
 * methods, so such a script runs and simply forgets on reload. Where the
 * browser allows it, nothing changes.
 */
export const storageShimScript = `
    for (const name of ['localStorage', 'sessionStorage']) {
      try { void window[name].length; continue; } catch {}
      const values = new Map();
      const memory = {
        get length() { return values.size; },
        clear() { values.clear(); },
        getItem(key) { return values.has(String(key)) ? values.get(String(key)) : null; },
        key(index) { return Array.from(values.keys())[index] ?? null; },
        removeItem(key) { values.delete(String(key)); },
        setItem(key, value) { values.set(String(key), String(value)); },
      };
      try { Object.defineProperty(window, name, {configurable: true, get: () => memory}); } catch {}
    }
`;
