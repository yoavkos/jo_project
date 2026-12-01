// Calls to Google's APIs with the signed-in user's token.
import { signOut, token } from "./auth";

export class SignedOut extends Error {}

export type Api = (url: string, init?: RequestInit) => Promise<any>;

/** Call a Google API; a missing or expired sign-in throws SignedOut, any other failure an Error. */
export const google: Api = async (url, init = {}) => {
  const access = token();
  if (!access) throw new SignedOut();
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (response.status === 401) {
    signOut();
    throw new SignedOut();
  }
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response.json();
};
