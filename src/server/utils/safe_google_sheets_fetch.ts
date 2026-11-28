export const MAX_CSV_RESPONSE_BYTES = 64 * 1024; // 64 KB hard cap
export const MAX_GOOGLE_REDIRECTS = 3;

/**
 * Validates that a user-configured Google Sheets CSV URL strictly points to HTTPS
 * docs.google.com/spreadsheets/... or *.googleusercontent.com (preventing SSRF).
 */
export function validateGoogleSheetsCsvUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('INVALID_CSV_URL: Đường dẫn CSV không đúng định dạng URL hợp lệ.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('INVALID_CSV_URL: Chỉ chấp nhận giao thức bảo mật HTTPS cho đường dẫn Google Sheets CSV.');
  }
  if (parsed.username || parsed.password || parsed.port) {
    throw new Error('INVALID_CSV_URL: Không chấp nhận cổng tùy chỉnh hoặc thông tin xác thực nhúng trong URL.');
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  const isDocsGoogle = host === 'docs.google.com' && parsed.pathname.startsWith('/spreadsheets/');
  const isGoogleUserContent = /^[a-z0-9-]+\.googleusercontent\.com$/.test(host);

  if (!isDocsGoogle && !isGoogleUserContent) {
    throw new Error(
      'INVALID_CSV_URL: Đường dẫn CSV chỉ được phép trỏ tới docs.google.com/spreadsheets/... hoặc *.googleusercontent.com.'
    );
  }

  return parsed.toString();
}

export async function readResponseTextCapped(
  res: Response,
  maxBytes = MAX_CSV_RESPONSE_BYTES
): Promise<string> {
  const contentLength = Number(res.headers?.get?.('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error(`CSV_RESPONSE_TOO_LARGE: Phản hồi vượt quá giới hạn an toàn (${maxBytes} bytes).`);
  }

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel().catch(() => {});
            throw new Error(`CSV_RESPONSE_TOO_LARGE: Phản hồi vượt quá giới hạn an toàn (${maxBytes} bytes).`);
          }
          chunks.push(value);
        }
      }
    } finally {
      reader.releaseLock();
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return new TextDecoder('utf-8').decode(merged);
  }

  const text = await res.text();
  if (Buffer.byteLength(text, 'utf-8') > maxBytes) {
    throw new Error(`CSV_RESPONSE_TOO_LARGE: Phản hồi vượt quá giới hạn an toàn (${maxBytes} bytes).`);
  }
  return text;
}

export async function fetchGoogleSheetCsvSafely(
  fetchFn: typeof fetch,
  rawUrl: string
): Promise<string> {
  let targetUrl = validateGoogleSheetsCsvUrl(rawUrl);
  let res: Response | null = null;

  for (let hop = 0; hop <= MAX_GOOGLE_REDIRECTS; hop++) {
    res = await fetchFn(targetUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers?.get?.('location') || '';
      if (!loc || hop === MAX_GOOGLE_REDIRECTS) {
        throw new Error(
          'INVALID_CSV_REDIRECT: Chuyển hướng Google Sheet CSV không hợp lệ hoặc vượt quá số lần cho phép.'
        );
      }
      const resolvedRedirect = new URL(loc, targetUrl).toString();
      targetUrl = validateGoogleSheetsCsvUrl(resolvedRedirect);
      continue;
    }
    break;
  }

  if (!res || !res.ok) {
    throw new Error(`Google Sheet CSV HTTP ${res?.status ?? 0}`);
  }
  return readResponseTextCapped(res, MAX_CSV_RESPONSE_BYTES);
}
