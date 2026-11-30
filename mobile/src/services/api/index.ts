export {
  changePassword,
  fetchGeography,
  getMe,
  login,
  logout,
  register,
  testBackendConnection,
  type ConnectionCheckResult,
} from './auth';
export {
  ApiError,
  apiDelete,
  apiGet,
  apiPost,
  apiPut,
  apiRequest,
  resolveApiImageUri,
  subscribeUnauthorized,
  type ApiRequestOptions,
} from './client';
export {
  getApiBaseUrl,
  getDefaultApiBaseUrl,
  normalizeApiBaseUrl,
  resetApiBaseUrl,
  setApiBaseUrl,
  subscribeApiBaseUrl,
} from './config';
export type {
  ChangePasswordPayload,
  CredentialProtection,
  GeoCommune,
  GeoProvince,
  GeoRegion,
  GeographyCollection,
  LoginPayload,
  RegisterAddressPayload,
  RegisterPayload,
  UserProfile,
} from './types';
