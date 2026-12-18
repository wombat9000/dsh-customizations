// DSH 0.3.0 routes pass the admitted Peer as the handler's third argument; a
// route marked `auth: "required"` does nothing without one. Fixtures that call a
// registered route directly use this to apply the same admission the Host
// WebServer applies: the `webserver/authorize` bail that Connection answers
// through its registered authentication providers.

/**
 * Admit one memory request as the Host WebServer would.
 * @param ctx - Context whose Connection answers `webserver/authorize`.
 * @param req - request with `method`, `url` and `headers`.
 * @param auth - the route's declared policy; DSH defaults to `required`.
 * @returns `{ kind: 'allow', peer }` or `{ kind: 'deny', status }`.
 */
export function admit(ctx, req, auth = 'required') {
  const request = {
    headers: req.headers,
    method: req.method,
    url: new URL(req.url ?? '/', 'http://localhost'),
    transport: 'http',
  }
  const policy = typeof auth === 'function' ? auth(request) : (auth ?? 'required')
  if (policy === 'deny') return { kind: 'deny', status: 403 }
  const admission =
    ctx.bail('webserver/authorize', request, policy) ??
    (policy === 'anonymous' ? { kind: 'allow' } : { kind: 'deny', status: 503 })
  if (admission.kind === 'allow' && policy === 'required' && admission.peer === undefined)
    return { kind: 'deny', status: 503 }
  return admission
}

/**
 * Call a registered route handler after WebServer admission.
 * @returns the admission, so callers can assert a denial.
 */
export async function dispatch(ctx, route, req, res) {
  const admission = admit(ctx, req, route.auth)
  if (admission.kind === 'deny') {
    res.writeHead(admission.status)
    res.end()
    return admission
  }
  await route.handler(req, res, admission.peer)
  return admission
}
