'use strict';
// Values built from the text of a file, built again when the file changes.

const fs = require('fs');

const caches = new Map();

// build(text) for the file, or null if it cannot be read
function cached(file, build)
{
  let st;
  try
  {
    st = fs.statSync(file);
  }
  catch
  {
    return null;
  }
  if (!caches.has(build)) caches.set(build, new Map());
  const cache = caches.get(build);
  const c = cache.get(file);
  if (c && c.mtimeMs === st.mtimeMs) return c.value;
  const value = build(fs.readFileSync(file, 'utf8'));
  cache.set(file, { mtimeMs: st.mtimeMs, value });
  return value;
}

module.exports = { cached };
