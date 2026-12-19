/* eslint-disable @typescript-eslint/no-require-imports -- Node test loader compiles the shared TypeScript schema. */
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
const { handleV1 } = require('../lib/contracts/v1/gateway.ts')
const origin = 'https://shop.example.test'

test('C5 BFF allows only typed delivery lookup routes and validates provider DTOs', async () => {
  const paths = []
  const backend = async (path) => {
    paths.push(path)
    if (path.startsWith('/v1/delivery/cities'))
      return Response.json({
        data: [
          {
            settlementRef: 'settlement',
            deliveryCityRef: 'city',
            label: 'Місто',
            area: null,
            region: null,
          },
        ],
      })
    return Response.json({
      data: [
        {
          ref: 'branch',
          cityRef: 'city',
          cityLabel: 'Місто',
          label: 'Відділення',
          number: '1',
          shortAddress: null,
          kind: 'np_warehouse',
        },
      ],
    })
  }
  const city = await handleV1(
    new Request(`${origin}/api/v1/delivery/cities?query=%20%D0%9A%D0%B8%D1%97%D0%B2%20`),
    ['delivery', 'cities'],
    backend,
  )
  assert.equal(city.status, 200)
  assert.equal(paths[0], '/v1/delivery/cities?query=%D0%9A%D0%B8%D1%97%D0%B2')
  const warehouse = await handleV1(
    new Request(`${origin}/api/v1/delivery/warehouses?cityRef=city&method=np_warehouse`),
    ['delivery', 'warehouses'],
    backend,
  )
  assert.equal(warehouse.status, 200)
  assert.equal(paths[1], '/v1/delivery/warehouses?cityRef=city&method=np_warehouse')
  const invalid = await handleV1(
    new Request(`${origin}/api/v1/delivery/warehouses?cityRef=city&method=courier`),
    ['delivery', 'warehouses'],
    backend,
  )
  assert.equal(invalid.status, 400)
  assert.equal(paths.length, 2)
})

test('C5 BFF preserves provider outage instead of pretending the list is empty', async () => {
  const backend = async () =>
    Response.json(
      {
        error: {
          code: 'DELIVERY_UNAVAILABLE',
          message: 'Unavailable',
          fieldErrors: {},
          requestId: 'synthetic-request',
        },
      },
      { status: 503 },
    )
  const response = await handleV1(
    new Request(`${origin}/api/v1/delivery/cities?query=%D0%9A%D0%B8%D1%97%D0%B2`),
    ['delivery', 'cities'],
    backend,
  )
  assert.equal(response.status, 503)
  assert.equal((await response.json()).error.code, 'DELIVERY_UNAVAILABLE')
})
