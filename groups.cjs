// Group metadata only labels the connections already in the authorized list.
// Keep paths as arrays. A slash may be part of a Guacamole folder name.
function folderIndex(tree) {
  const groups = new Map()
  const members = new Map()
  if (
    !tree ||
    typeof tree !== 'object' ||
    Array.isArray(tree) ||
    tree.identifier == null
  )
    return null
  const todo = [[tree, []]]
  while (todo.length) {
    const [node, path] = todo.pop()
    if (!node || node.identifier == null || groups.has(String(node.identifier)))
      continue
    groups.set(String(node.identifier), path)
    for (const child of node.childConnections || []) {
      if (child?.identifier != null) members.set(String(child.identifier), path)
    }
    for (const child of node.childConnectionGroups || []) {
      if (typeof child?.name === 'string' && child.name && path.length < 64)
        todo.push([child, [...path, child.name]])
    }
  }
  return { groups, members }
}
async function listConnections(base, source, token, request) {
  const path = base + '/api/session/data/' + encodeURIComponent(source) + '/'
  async function get(endpoint, timeout) {
    const response = await request(path + endpoint, {
      method: 'GET',
      headers: { 'Guacamole-Token': token },
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
    })
    if (!response.ok) throw Error('Cannot list ' + endpoint + '.')
    return response.json()
  }
  const [connections, index] = await Promise.all([
    get('connections', 15000),
    get('connectionGroups/ROOT/tree', 6000)
      .then(folderIndex)
      .catch(() => null),
  ])
  return Object.values(connections).map(
    ({ name, identifier, protocol, parentIdentifier }) => ({
      name,
      identifier,
      protocol,
      source,
      folders:
        index?.members.get(String(identifier)) ??
        index?.groups.get(String(parentIdentifier)) ??
        (parentIdentifier === 'ROOT' ? [] : null),
    }),
  )
}
module.exports = { listConnections }
