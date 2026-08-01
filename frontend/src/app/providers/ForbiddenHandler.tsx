import { useEffect } from 'react';
import { forbiddenErrorBus } from '../../shared/api/forbidden-error-handler';
import { useNotifier } from './NotifierProvider';

export const ForbiddenHandler = () => {
  const { notifyError } = useNotifier();

  useEffect(() => {
    const unsub = forbiddenErrorBus.subscribe((info) => {
      const isDev = import.meta.env.DEV;

      if (isDev) {
        let msg = 'Недостаточно прав.';
        if (info.requiredPermission) {
          msg += `\nТребуется permission: ${info.requiredPermission}`;
        }
        if (info.requestPath) {
          msg += `\nEndpoint: ${info.requestMethod ?? ''} ${info.requestPath}`;
        }
        notifyError(msg);
      } else {
        notifyError('Недостаточно прав для выполнения операции.');
      }
    });

    return unsub;
  }, [notifyError]);

  return null;
};
