/**
 * Centralized API configuration
 * Gets the API base URL from environment variables with fallback
 */
export const getApiBaseUrl = (): string => {
  return process.env.REACT_APP_API_BASE_URL || 'http://localhost:8000';
};

/**
 * Get the full API URL (base URL + /api)
 */
export const getApiUrl = (): string => {
  const baseUrl = getApiBaseUrl();
  // Remove trailing slash if present
  const cleanBaseUrl = baseUrl.replace(/\/+$/, '');
  return `${cleanBaseUrl}/api`;
};

/**
 * Get the storage URL (base URL + /storage)
 */
export const getStorageUrl = (): string => {
  const baseUrl = getApiBaseUrl();
  // Remove trailing slash if present
  const cleanBaseUrl = baseUrl.replace(/\/+$/, '');
  return `${cleanBaseUrl}/storage`;
};

