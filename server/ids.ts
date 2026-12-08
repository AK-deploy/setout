/** The shape of a browser session id: what the web app sends in `x-session`, and what an agent passes as `session_id`. */
export const SESSION = /^[A-Za-z0-9_-]{16,64}$/;
