// CSRF protection = SameSite=Lax session cookie + Origin check on every non-GET request (see originAllowed in http.ts).
export { originAllowed } from "./http";
