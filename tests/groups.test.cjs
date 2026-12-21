const test = require('node:test')
const assert = require('node:assert/strict')
const { listConnections } = require('../groups.cjs')
const { getAccount } = require('../auth.cjs')
const { allowAPI } = require('../policy.cjs')
const base = 'https://gateway.example.org/guacamole'
const policy = { guacamole: base }
const path = base + '/api/session/data/test/connectionGroups/ROOT/tree'
const entries = {
  a: {
    identifier: '1',
    name: 'Billing',
    protocol: 'rdp',
    parentIdentifier: 'East',
  },
  b: {
    identifier: '2',
    name: 'Admin',
    protocol: 'ssh',
    parentIdentifier: 'ROOT',
  },
  c: { identifier: '3', name: 'Ops', protocol: 'ssh' },
}
const tree = {
  identifier: 'ROOT',
  childConnectionGroups: [
    {
      identifier: 'NA',
      name: 'North America',
      childConnectionGroups: [
        {
          identifier: 'East',
          name: 'East / Primary',
          childConnections: [
            { identifier: '99', name: 'Other' },
            { identifier: '3' },
          ],
        },
      ],
    },
  ],
}

test('only read-only access to the approved Guacamole ROOT tree is added', () => {
  assert(allowAPI(policy, path, 'GET'))
  for (const method of ['PUT', 'POST', 'DELETE', 'PATCH'])
    assert(!allowAPI(policy, path, method))
  for (const url of [
    path + '?token=x',
    path + '/other',
    path.replace('ROOT', 'abc'),
    path.replace('gateway', 'other'),
    path.replace('https:', 'http:'),
    path.replace('/ROOT/tree', ''),
  ]) {
    assert(!allowAPI(policy, url, 'GET'))
  }
})
test('nested folders label only listed connections, using IDs or parent IDs', async () => {
  const seen = []
  const result = await listConnections(
    base,
    'test',
    'fixture',
    async (url, opts) => {
      seen.push([
        url,
        opts.method,
        opts.headers['Guacamole-Token'],
        opts.redirect,
      ])
      return Response.json(url === path ? tree : entries)
    },
  )
  assert.deepEqual(seen, [
    [base + '/api/session/data/test/connections', 'GET', 'fixture', 'error'],
    [path, 'GET', 'fixture', 'error'],
  ])
  assert.deepEqual(
    result.map((x) => x.identifier),
    ['1', '2', '3'],
  )
  assert.deepEqual(
    result.map((x) => x.folders),
    [
      ['North America', 'East / Primary'],
      [],
      ['North America', 'East / Primary'],
    ],
  )
})
test('connection list remains available if folders are forbidden, malformed or offline', async () => {
  for (const getTree of [
    () => new Response(null, { status: 403 }),
    () => Response.json({}),
    () => {
      throw Error('offline')
    },
  ]) {
    const result = await listConnections(
      base,
      'test',
      'fixture',
      async (url) => (url === path ? getTree() : Response.json(entries)),
    )
    assert.deepEqual(
      result.map((x) => x.folders),
      [null, [], null],
    )
  }
})
test('identical connection IDs in different data sources keep independent paths', async () => {
  const result = await getAccount(
    base,
    { authToken: 'fixture', availableDataSources: ['west', 'east'] },
    async (url) => {
      if (url.endsWith('/connections')) return Response.json({ a: entries.a })
      const name = url.includes('/west/') ? 'West' : 'East'
      return Response.json({
        identifier: 'ROOT',
        childConnectionGroups: [{ identifier: 'East', name }],
      })
    },
  )
  assert.deepEqual(
    result.connections.map((c) => [c.source, c.folders]),
    [
      ['west', ['West']],
      ['east', ['East']],
    ],
  )
})
