// Utility function to get auth token from localStorage
export const getAuthToken = (): string | null => {
  return localStorage.getItem("auth_token");
};

// Utility function to set auth token
export const setAuthToken = (token: string): void => {
  localStorage.setItem("auth_token", token);
};

// Utility function to remove auth token
export const removeAuthToken = (): void => {
  localStorage.removeItem("auth_token");
  localStorage.removeItem("auth_user");
};

// Helper function to get headers with auth token
export const getAuthHeaders = (): HeadersInit => {
  const token = getAuthToken();
  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };
  
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  
  return headers;
};

