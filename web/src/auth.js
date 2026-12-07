import { PublicClientApplication, InteractionRequiredAuthError } from "@azure/msal-browser";
import { CLIENT_ID, TENANT_ID } from "./config";

const scopes = [`api://${CLIENT_ID}/access_as_user`];

export const msal = new PublicClientApplication({
  auth: {
    clientId: CLIENT_ID,
    authority: `https://login.microsoftonline.com/${TENANT_ID}`,
    redirectUri: window.location.origin + "/",
  },
  cache: { cacheLocation: "sessionStorage" },
});

// Returns the signed-in account, and whether this page load is the return from a login.
export async function startAuth() {
  await msal.initialize();
  const result = await msal.handleRedirectPromise();
  const account = result?.account ?? msal.getAllAccounts()[0] ?? null;
  if (account) msal.setActiveAccount(account);
  return { account, justSignedIn: !!result };
}

export const signIn = () => msal.loginRedirect({ scopes });
export const signOut = () => msal.logoutRedirect();

export async function getToken() {
  try {
    const r = await msal.acquireTokenSilent({ scopes, account: msal.getActiveAccount() });
    return r.accessToken;
  } catch (e) {
    if (e instanceof InteractionRequiredAuthError) await msal.acquireTokenRedirect({ scopes });
    throw e;
  }
}
