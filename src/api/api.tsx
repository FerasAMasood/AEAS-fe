// src/api/axiosInstance.ts
import axios from 'axios';
import { getApiUrl } from '../utils/apiConfig';

const api = axios.create({
  baseURL: getApiUrl(),
});

export default api;

export const fetchData = async (endPoint: string) => {
    
  const response = await api.get(endPoint); // Replace with your API endpoint
  if (!(response.status === 200)) {
    throw new Error("Network response was not ok");
  }

  return response.data;
};