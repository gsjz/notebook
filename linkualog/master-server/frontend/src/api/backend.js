const envBackendUrl = String(import.meta.env.VITE_BACKEND_URL || '').trim();
const backendPort = String(import.meta.env.VITE_BACKEND_PORT || '').trim() || '8080';
const host = window.location.hostname || 'localhost';
const protocol = window.location.protocol || 'http:';
const currentOrigin = window.location.origin || `${protocol}//${host}`;
const devBackendUrl = `${protocol}//${host}:${backendPort}`;
const productionUrl = `${currentOrigin}${import.meta.env.BASE_URL}`;
export const BACKEND_URL = (envBackendUrl || (import.meta.env.DEV ? devBackendUrl : productionUrl)).replace(/\/+$/, '');
