import { useState } from "react";

export const useApiMutation = <Args, Result>(
  mutationFn: (payload: Args) => Promise<Result>,
) => {
  const [pending, setPending] = useState(false);

  const mutate = async (payload: Args): Promise<Result> => {
    setPending(true);
    try {
      return await mutationFn(payload);
    } finally {
      setPending(false);
    }
  };

  return {
    mutate,
    pending,
  };
};
