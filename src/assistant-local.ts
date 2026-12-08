export function localAssistantPage(): boolean {
  const origin = import.meta.env.VITE_ATLAS_ASSISTANT_ORIGIN ?? 'http://127.0.0.1:5196';
  return (import.meta.env.DEV || import.meta.env.VITE_ATLAS_LOCAL_BUILD === '1') && location.origin === origin;
}
