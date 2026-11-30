import {
  RevenueEntry,
  SocialClient,
  WebService,
  WorkspacePreference,
  WorkTask,
} from '../types';

export interface WorkspaceSyncSnapshot {
  version: 1;
  exportedAt: string;
  preference?: Partial<WorkspacePreference>;
  webServices: WebService[];
  socialClients: SocialClient[];
  tasks: WorkTask[];
  revenueEntries: RevenueEntry[];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function gzipBytes(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    await writer.write(bytes as unknown as BufferSource);
    await writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function gunzipBytes(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    await writer.write(bytes as unknown as BufferSource);
    await writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

export async function encodeSyncCode(snapshot: WorkspaceSyncSnapshot): Promise<string> {
  const json = JSON.stringify(snapshot);
  const rawBytes = new TextEncoder().encode(json);
  const compressed = await gzipBytes(rawBytes);
  if (compressed && compressed.length < rawBytes.length) {
    return `PDZ1:${bytesToBase64Url(compressed)}`;
  }
  return `PD1:${bytesToBase64Url(rawBytes)}`;
}

export function extractSyncTokenFromInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  const hashIdx = trimmed.indexOf('#sync=');
  if (hashIdx !== -1) {
    return decodeURIComponent(trimmed.slice(hashIdx + 6).trim());
  }
  const queryIdx = trimmed.indexOf('sync=');
  if (queryIdx !== -1 && (trimmed.startsWith('http://') || trimmed.startsWith('https://'))) {
    try {
      const u = new URL(trimmed);
      const val = u.searchParams.get('sync') || u.hash.replace(/^#sync=/, '');
      if (val) return decodeURIComponent(val);
    } catch {
      // fall through
    }
  }
  return trimmed;
}

export async function decodeSyncInput(rawInput: string): Promise<WorkspaceSyncSnapshot> {
  const token = extractSyncTokenFromInput(rawInput);
  if (!token) {
    throw new Error('Chưa có mã hoặc link đồng bộ.');
  }

  let jsonText = '';
  if (token.startsWith('{')) {
    jsonText = token;
  } else if (token.startsWith('PDZ1:')) {
    const compressed = base64UrlToBytes(token.slice(5));
    const decompressed = await gunzipBytes(compressed);
    if (!decompressed) {
      throw new Error('Trình duyệt không giải nén được mã này. Hãy dùng file .json để chuyển.');
    }
    jsonText = new TextDecoder().decode(decompressed);
  } else if (token.startsWith('PD1:')) {
    const raw = base64UrlToBytes(token.slice(4));
    jsonText = new TextDecoder().decode(raw);
  } else {
    throw new Error('Mã hoặc link đồng bộ không đúng định dạng PulseDesk.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Dữ liệu đồng bộ bị cắt thiếu hoặc không hợp lệ.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Cấu trúc dữ liệu không hợp lệ.');
  }

  const obj = parsed as Partial<WorkspaceSyncSnapshot>;
  if (
    !Array.isArray(obj.webServices) ||
    !Array.isArray(obj.socialClients) ||
    !Array.isArray(obj.tasks) ||
    !Array.isArray(obj.revenueEntries)
  ) {
    throw new Error('File hoặc mã không chứa đủ bảng dữ liệu PulseDesk.');
  }

  return {
    version: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    preference: obj.preference,
    webServices: obj.webServices,
    socialClients: obj.socialClients,
    tasks: obj.tasks,
    revenueEntries: obj.revenueEntries,
  };
}
