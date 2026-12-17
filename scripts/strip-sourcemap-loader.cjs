/* r3f-perf ships roboto.woff.mjs with a source map whose source is the binary roboto.woff;
   Turbopack's dev server reads it as text and fails ("invalid utf-8 sequence"). Dropping the
   sourceMappingURL comment from that one module avoids it. */
module.exports = function stripSourceMap(source) {
  return String(source).replace(/\n\/\/# sourceMappingURL=.*$/m, '');
};
