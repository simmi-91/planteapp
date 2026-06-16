export async function callGemini(prompt: string, model?: string): Promise<string> {
  const res = await fetch('/api/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, model }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? `Gemini-feil (${res.status})`);
  }

  const data = await res.json();
  return data.text as string;
}
