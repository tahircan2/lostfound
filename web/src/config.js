// Public identifiers, not secrets. CI overrides them with VITE_* values from Terraform outputs.
const env = import.meta.env;
export const API_URL = env.VITE_API_URL || "https://nnu7pdjqff.execute-api.eu-central-1.amazonaws.com";
export const TENANT_ID = env.VITE_TENANT_ID || "391ee0f4-8635-479b-9a94-f60d27fc0980";
export const CLIENT_ID = env.VITE_CLIENT_ID || "056f3fb9-06bb-4f8a-b968-ecab95e35edd";
export const GA_ID = env.VITE_GA_ID || ""; // analytics is off when empty
