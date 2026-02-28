import {
  CapsuleItem,
  CapsuleSummary,
  CreateItemInput,
  CreateItemUploadUrlInput,
  CreateItemUploadUrlResponse,
  CreateCapsuleCoverUploadUrlInput,
  CreateCapsuleCoverUploadUrlResponse,
  CreateCapsuleInput,
  PublishedCapsuleDetail,
  PublishedCapsuleSummary,
  SearchMode,
  SearchResponse,
  UpdateCapsuleInput,
} from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    credentials: 'include',
    cache: 'no-store',
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `Request failed: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const api = {
  signup: (input: { name: string; email: string; password: string }) =>
    request<{ user: { id: string; email: string; name: string } }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  login: (input: { email: string; password: string }) =>
    request<{ user: { id: string; email: string; name: string } }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  me: () => request<{ userId: string; email: string }>('/auth/me'),
  logout: () => request<{ ok: true }>('/auth/logout', { method: 'POST' }),
  listCapsules: () => request<CapsuleSummary[]>('/capsules/mine'),
  listPublishedCapsules: () => request<PublishedCapsuleSummary[]>('/capsules/published'),
  getPublishedCapsule: (capsuleId: string) => request<PublishedCapsuleDetail>(`/capsules/published/${capsuleId}`),
  createCapsule: (input: CreateCapsuleInput) =>
    request<CapsuleSummary>('/capsules', { method: 'POST', body: JSON.stringify(input) }),
  createCapsuleCoverUploadUrl: (capsuleId: string, input: CreateCapsuleCoverUploadUrlInput) =>
    request<CreateCapsuleCoverUploadUrlResponse>(`/capsules/${capsuleId}/cover-upload-url`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateCapsule: (capsuleId: string, input: UpdateCapsuleInput) =>
    request<CapsuleSummary>(`/capsules/${capsuleId}`, { method: 'PATCH', body: JSON.stringify(input) }),
  deleteCapsule: (capsuleId: string) => request<{ ok: true }>(`/capsules/${capsuleId}`, { method: 'DELETE' }),
  listItems: (capsuleId: string) => request<CapsuleItem[]>(`/items/capsule/${capsuleId}`),
  createItem: (input: CreateItemInput) => request<CapsuleItem>('/items', { method: 'POST', body: JSON.stringify(input) }),
  deleteItem: (itemId: string) => request<{ ok: true }>(`/items/${itemId}`, { method: 'DELETE' }),
  createItemUploadUrl: (input: CreateItemUploadUrlInput) =>
    request<CreateItemUploadUrlResponse>('/items/upload-url', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  getItemDownloadUrl: (itemId: string) => request<{ downloadUrl: string; expiresIn: number }>(`/items/${itemId}/download-url`),
  search: (input: { query: string; mode: SearchMode; pageToken?: string }) =>
    request<SearchResponse>('/search/query', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  chat: (capsuleId: string, message: string) =>
    request<{ answer: string; citations: Array<{ id: string; score: number }> }>(`/chat/capsules/${capsuleId}`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
};
