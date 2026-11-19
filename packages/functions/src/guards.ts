export function validateFoundryEndpoint(value: string): string {
  const url = new URL(value);
  if (
    url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
    (url.port && url.port !== '443') || url.pathname !== '/' ||
    !['.openai.azure.com', '.cognitiveservices.azure.com', '.services.ai.azure.com'].some(suffix => url.hostname.endsWith(suffix))
  ) throw new Error('Use an Azure OpenAI/Foundry resource root endpoint.');
  return url.origin;
}

export function validateQuestion(question: string): string | null {
  return typeof question !== 'string' || !question.trim() || question.length > 2000
    ? 'Enter a question between 1 and 2,000 characters.'
    : null;
}

export function validateFoundryConfig(endpoint: string, deployment: string, key: string) {
  const root = validateFoundryEndpoint(endpoint);
  if (
    typeof deployment !== 'string' || deployment === 'UNCONFIGURED' || !/^[\w.-]{1,128}$/.test(deployment) ||
    typeof key !== 'string' || !key.trim() || key === 'UNCONFIGURED'
  ) throw new Error('Foundry configuration is incomplete.');
  return { endpoint: root, deployment, key };
}
