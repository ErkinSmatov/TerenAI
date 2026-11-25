// Фаза 81: хеши подключения пациента. Открытый код и номер в базе и в
// строках компонента rate-limiter не хранятся.

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// SHA-256 hex от `${connectionId}:${code}` (codeHash в phoneConnections).
export async function hashConnectCode(
  connectionId: string,
  code: string,
): Promise<string> {
  return await sha256Hex(`${connectionId}:${code}`);
}

// Сравнение без раннего выхода по содержимому.
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// Ключ лимитера connectPhoneSend: SHA-256 hex от `connect:${e164}`.
// Строки rate-limiter бессрочны, открытый номер в них попасть не должен.
export async function phoneLimiterKey(e164: string): Promise<string> {
  return await sha256Hex(`connect:${e164}`);
}
