/**
 * Clean up client-side caches and UI state on logout.
 *
 * Delegates to the centralized Cleanup Registry. Each feature module
 * self-registers its own cleanup at module load time — no dynamic
 * bundler imports, zero network dependency, full decoupling.
 * The function itself never throws — callers can safely await it.
 */
import { cleanupRegistry } from '../../core/cleanupRegistry';

export async function clearClientState(): Promise<void> {
  await cleanupRegistry.runAll();
}
