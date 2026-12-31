const labels = { google: 'Google', azure: 'Microsoft' } as const;

export type OAuthProvider = keyof typeof labels;

export const providerLabel = (provider: OAuthProvider) => labels[provider];

export const parseProviders = (value: string | undefined): OAuthProvider[] =>
  (value ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name): name is OAuthProvider => Object.hasOwn(labels, name));
