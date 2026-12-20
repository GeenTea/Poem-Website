// Client API for account settings (browser). The token is added by the app/api/[...path] proxy.

export const PASSWORD_MIN = 6; // same as registration
export const PASSWORD_MAX = 128;
// Same as USERNAME_PATTERN on the backend: a-z, 0-9, "_" and ".", 3-20 chars
export const USERNAME_PATTERN = /^[a-z0-9_.]{3,20}$/;

/** Error carrying the server's message; backend messages are already user-friendly */
export class AccountRequestError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// All-poems export has its own route handler to keep the Content-Disposition header
export const EXPORT_URL = "/api/account/export";
// Word the user has to type to confirm account deletion
export const DELETE_CONFIRM_WORD = "DELETE";

async function send<T>(method: "POST" | "PATCH", path: string, body?: unknown, url = `/api/users/me${path}`): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = Array.isArray(data.message) ? data.message[0] : data.message;
    throw new AccountRequestError(res.status, message || "Something went wrong. Please try again.");
  }
  return data as T;
}

export const accountApi = {
  changePassword: (currentPassword: string, newPassword: string) =>
    send<{ ok: true }>("PATCH", "/password", { currentPassword, newPassword }),

  changeUsername: (username: string) => send<{ username: string }>("PATCH", "/username", { username }),

  /** Step 1: code to the current email. Returns the masked address the email went to */
  sendEmailCode: () => send<{ ok: true; email: string }>("POST", "/email/code"),
  /** Step 2: code -> one-time token */
  verifyEmailCode: (code: string) => send<{ emailToken: string }>("POST", "/email/verify", { code }),
  /** Step 3: new email */
  changeEmail: (emailToken: string, newEmail: string) =>
    send<{ email: string }>("PATCH", "/email", { emailToken, newEmail }),

  /** Delete the account permanently. Own route handler, it also clears the token cookies */
  deleteAccount: (password: string) => send<{ ok: true }>("POST", "", { password }, "/api/account/delete"),
};

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
