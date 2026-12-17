/** Keep sign-in returns local; never accept a protocol-relative external URL. */
export function localSignInDestination(path: string): string | null {
  return path.startsWith("/") && !path.startsWith("//") && !/[\\\r\n]/.test(path) ? path : null;
}

export function dashboardSignInUrl(destination: string): string {
  const params = new URLSearchParams({ mode: "signin", redirect: localSignInDestination(destination) || "/dashboard" });
  return `/get-started?${params.toString()}`;
}