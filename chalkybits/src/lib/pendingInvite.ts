// An invite link is often opened by someone who still has to create an account.
// The token waits here until they have signed in.
const key = 'chalkybits.invite';

export const pendingInvite = {
  get: () => localStorage.getItem(key),
  set: (token: string) => localStorage.setItem(key, token),
  clear: () => localStorage.removeItem(key),
};
