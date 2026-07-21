import { create } from 'zustand';

interface DeveloperModeStore {
  active: boolean;
  setActive: (active: boolean) => void;
}

/**
 * Хранилище состояния Developer Mode.
 *
 * <p>Источник истины — backend ({@code GET /api/dev/session}).
 * {@link DeveloperProvider} вызывает этот endpoint при монтировании
 * и обновляет store через {@code setActive(active)}.
 *
 * <p>Локальное хранение не используется — состояние всегда
 * синхронизировано с сервером. Это гарантирует, что после
 * рестарта backend, истечения сессии или её ручного отключения
 * frontend немедленно узнаёт актуальное состояние.
 */
export const useDeveloperModeStore = create<DeveloperModeStore>((set) => ({
  active: false,
  setActive: (active) => set({ active }),
}));
