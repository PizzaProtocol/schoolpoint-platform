export const SCHOOLPOINT_CHANNEL = 'schoolpoint';

export const EMAIL_VERIFIED_EVENT = 'EMAIL_VERIFIED';

export const postEmailVerified = () => {
  try {
    const channel = new BroadcastChannel(SCHOOLPOINT_CHANNEL);
    channel.postMessage({ type: EMAIL_VERIFIED_EVENT });
    channel.close();
  } catch {
    // BroadcastChannel not available — fallback: do nothing
  }
};
