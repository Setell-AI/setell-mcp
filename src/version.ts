/**
 * This package's version, in one place. MUST equal package.json "version":
 * the MCP client shows SERVER_INFO.version (index.ts), npm shows
 * package.json's, and the backend reads the X-Setell-MCP-Version header
 * (api-client.ts) to decide which autonomy classes this build can parse.
 * Bump this and package.json together on release.
 */
export const PACKAGE_VERSION = '0.16.0';

/**
 * Sent on every backend request. The backend lists an autonomy class added
 * after 0.11.0 (send_mail) only to a caller that sends 0.12.0 or later, so a
 * build whose schemas predate a class never receives it.
 */
export const CLIENT_VERSION_HEADER = 'X-Setell-MCP-Version';
