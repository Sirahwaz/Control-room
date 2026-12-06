export function authorizationSuccessResponse(approved, completed) {
  const headers = new Headers(approved.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify({ redirect_to: completed.redirectTo }), {
    status: 200,
    headers
  });
}
