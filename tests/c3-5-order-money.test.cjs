/* eslint-disable @typescript-eslint/no-require-imports -- Node test loader compiles a TypeScript formatter. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const test = require('node:test')
const ts = require('typescript')

require.extensions['.ts'] = (module, filename) => {
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText
  module._compile(code, filename)
}

const { formatOrderMoney } = require('../lib/orders/format-money.ts')

test('C3.5 keeps each historical order in its stored currency', () => {
  const usd = formatOrderMoney(23.49, 'USD')
  const uah = formatOrderMoney(23.49, 'UAH')
  assert.match(usd, /23[,.]49/)
  assert.match(uah, /23[,.]49/)
  assert.match(usd, /\$|USD/)
  assert.match(uah, /₴|UAH/)
  assert.notEqual(usd, uah)
  assert.equal(formatOrderMoney(Number.NaN, 'USD'), '—')
})
