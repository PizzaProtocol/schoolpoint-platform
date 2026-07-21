import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { accountApi, type EmailChangeRequest } from '../api/accountApi';

export const useEmailChangeStatus = () => {
  return useQuery({
    queryKey: ['email-change'],
    queryFn: () => accountApi.getEmailChangeStatus(),
    retry: false,
    refetchOnWindowFocus: true,
  });
};

export const useCreateEmailChange = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: EmailChangeRequest) => accountApi.createEmailChange(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['email-change'] });
      queryClient.invalidateQueries({ queryKey: ['user-me'] });
    },
  });
};

export const useResendEmailChange = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => accountApi.resendEmailChange(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['email-change'] });
    },
  });
};

export const useConfirmEmailChange = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (token: string) => accountApi.confirmEmailChange(token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['email-change'] });
      queryClient.invalidateQueries({ queryKey: ['user-me'] });
    },
  });
};

export const useCancelEmailChange = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => accountApi.cancelEmailChange(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['email-change'] });
      queryClient.invalidateQueries({ queryKey: ['user-me'] });
    },
  });
};
