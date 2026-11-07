const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');

// Isolated source modules with explicit service mocks; never loads .env files.
exports.createLoader = function createLoader({ env = {}, fetch = async () => { throw Error('Unexpected network'); }, overrides = {} } = {}) {
  const cache = new Map();
  function load(file) {
    const absolute = path.resolve(file);
    if (cache.has(absolute)) return cache.get(absolute).exports;
    const module = { exports: {} };
    cache.set(absolute, module);
    const source = stripTypeScriptTypes(fs.readFileSync(absolute, 'utf8'), { mode: 'transform' });
    const names = [...source.matchAll(/export\s+(?:async\s+)?(?:function|class|const|let)\s+(\w+)/g)].map(match => match[1]);
    const code = source
      .replace(/import\s+\{([^}]+)\}\s+from\s+["']([^"']+)["'];?/g, (_, bindings, name) => `const {${bindings.replace(/\s+as\s+/g, ': ')}} = require(${JSON.stringify(name)});`)
      .replace(/import\s+(\w+)\s+from\s+["']([^"']+)["'];?/g, 'const $1 = require("$2");')
      .replace(/export\s+default\s+/g, 'exports.default = ')
      .replace(/export\s+/g, '') + '\n' + names.map(name => `exports.${name} = ${name};`).join('\n');
    function resolve(name) {
      if (Object.hasOwn(overrides, name)) return overrides[name];
      if (name.startsWith('.') || name.startsWith('@/')) {
        let target = name.startsWith('@/') ? path.resolve('src', name.slice(2)) : path.resolve(path.dirname(absolute), name);
        if (!path.extname(target)) target += fs.existsSync(target + '.ts') ? '.ts' : '.tsx';
        return load(target);
      }
      return require(name);
    }
    vm.runInNewContext(code, { module, exports: module.exports, require: resolve, process: { env }, fetch,
      Buffer, URL, AbortSignal, Request, Response, TextDecoder, structuredClone, setTimeout, clearTimeout, console, crypto: require('node:crypto').webcrypto }, { filename: absolute });
    return module.exports;
  }
  return load;
};
