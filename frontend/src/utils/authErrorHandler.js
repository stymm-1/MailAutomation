/**
 * Check if an error is an authentication error
 */
export function isAuthError(error) {
  const errorMessage = error?.response?.data?.error || error?.message || '';
  const errorString = String(errorMessage).toLowerCase();
  
  return errorString.includes('authenticate') || 
         errorString.includes('no tokens available') ||
         errorString.includes('expired') ||
         errorString.includes('revoked') ||
         errorString.includes('invalid_grant');
}

/**
 * Handle authentication errors by triggering re-auth check
 */
export function handleAuthError(error) {
  if (isAuthError(error)) {
    // Trigger auth status re-check
    window.dispatchEvent(new Event('auth-error'));
    // Reload page to show auth screen
    window.location.reload();
    return true;
  }
  return false;
}

