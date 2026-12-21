import { useCallback, useEffect, useRef, useState } from "react";
import {
  bookSlotForSelf,
  bookSlotOnBehalf,
  cancelPastorSlot,
  changeBooking,
  changePolicy,
  completeBooking,
  createPastorSlots,
  getPastoralOfficeAccess,
  listBookings,
  listConfidentialNotes,
  listMyPastorSlots,
  listOpenSlots,
  saveConfidentialNote,
} from "./api";
import type { PastoralOfficeAccess, PastoralOfficeBookingScope } from "./types";

type Listener = () => void;
const scheduleListeners = new Set<Listener>();
const notesListeners = new Set<Listener>();

function notifyScheduleChanged() {
  for (const listener of scheduleListeners) {
    listener();
  }
}

function notifyNotesChanged() {
  for (const listener of notesListeners) {
    listener();
  }
}

interface QueryState<T> {
  data: T | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

function useAsyncQuery<T>(
  key: string,
  enabled: boolean,
  fetcher: (signal: AbortSignal) => Promise<T>,
  channel: "schedule" | "notes" | "none" = "schedule",
): QueryState<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [isLoading, setIsLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const lastKeyRef = useRef(key);

  useEffect(() => {
    if (channel === "none") return;
    const listener = () => setRevision((prev) => prev + 1);
    const set = channel === "notes" ? notesListeners : scheduleListeners;
    set.add(listener);
    return () => {
      set.delete(listener);
    };
  }, [channel]);

  useEffect(() => {
    const keyChanged = lastKeyRef.current !== key;
    lastKeyRef.current = key;
    if (keyChanged) {
      setData(undefined);
    }

    if (!enabled) {
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading((prev) => prev || keyChanged || data === undefined);
    setError(null);

    fetcherRef
      .current(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setData(next);
          setError(null);
          setIsLoading(false);
        }
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause : new Error(String(cause)));
        setIsLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [key, enabled, revision]);

  const refetch = useCallback(async () => {
    setRevision((prev) => prev + 1);
  }, []);

  return {
    data,
    isLoading,
    isError: error !== null,
    error,
    refetch,
  };
}

interface MutationState<TInput, TResult> {
  isPending: boolean;
  isSuccess: boolean;
  isError: boolean;
  error: Error | null;
  data: TResult | undefined;
  mutateAsync: (input: TInput) => Promise<TResult>;
  mutate: (input: TInput, callbacks?: { onSuccess?: (result: TResult) => void }) => void;
  reset: () => void;
}

function useAsyncMutation<TInput, TResult>(
  fn: (input: TInput) => Promise<TResult>,
  options?: {
    onSuccess?: (result: TResult, input: TInput) => void;
    onSettled?: () => void;
  },
): MutationState<TInput, TResult> {
  const [isPending, setIsPending] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [data, setData] = useState<TResult | undefined>(undefined);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const reset = useCallback(() => {
    setIsSuccess(false);
    setError(null);
  }, []);

  const mutateAsync = useCallback(async (input: TInput): Promise<TResult> => {
    setIsPending(true);
    setIsSuccess(false);
    setError(null);
    try {
      const result = await fnRef.current(input);
      setData(result);
      setIsSuccess(true);
      optionsRef.current?.onSuccess?.(result, input);
      return result;
    } catch (cause) {
      const err = cause instanceof Error ? cause : new Error(String(cause));
      setError(err);
      throw err;
    } finally {
      setIsPending(false);
      optionsRef.current?.onSettled?.();
    }
  }, []);

  const mutate = useCallback(
    (input: TInput, callbacks?: { onSuccess?: (result: TResult) => void }) => {
      mutateAsync(input)
        .then((result) => {
          callbacks?.onSuccess?.(result);
        })
        .catch(() => {
          /* error captured in state */
        });
    },
    [mutateAsync],
  );

  return {
    isPending,
    isSuccess,
    isError: error !== null,
    error,
    data,
    mutateAsync,
    mutate,
    reset,
  };
}

export function usePastoralOfficeAccess(userId: string | null, enabled: boolean) {
  return useAsyncQuery<PastoralOfficeAccess>(
    `access:${userId ?? "anon"}`,
    Boolean(userId) && enabled,
    (signal) => getPastoralOfficeAccess(signal),
    "none",
  );
}

export function useOpenSlots(userId: string | null, enabled: boolean, pastorId?: string) {
  return useAsyncQuery(
    `open-slots:${userId ?? "anon"}:${pastorId ?? "all"}`,
    Boolean(userId) && enabled,
    (signal) => listOpenSlots({ pastorId }, signal),
    "schedule",
  );
}

export function useChangePolicy(userId: string | null, enabled: boolean) {
  return useAsyncQuery(
    `policy:${userId ?? "anon"}`,
    Boolean(userId) && enabled,
    (signal) => changePolicy(null, signal),
    "schedule",
  );
}

export function useUpdateChangePolicy() {
  return useAsyncMutation((hours: number) => changePolicy(hours), {
    onSuccess: () => {
      notifyScheduleChanged();
    },
  });
}

export function useMyPastorSlots(userId: string | null, enabled: boolean, includePast = false) {
  return useAsyncQuery(
    `pastor-slots:${userId ?? "anon"}:${includePast ? "1" : "0"}`,
    Boolean(userId) && enabled,
    (signal) => listMyPastorSlots(includePast, signal),
    "schedule",
  );
}

export function usePastoralBookings(
  userId: string | null,
  scope: PastoralOfficeBookingScope,
  enabled: boolean,
) {
  return useAsyncQuery(
    `bookings:${userId ?? "anon"}:${scope}`,
    Boolean(userId) && enabled,
    (signal) => listBookings(scope, signal),
    "schedule",
  );
}

export function useConfidentialNotes(
  userId: string | null,
  bookingId: string | null,
  enabled: boolean,
) {
  return useAsyncQuery(
    `notes:${userId ?? "anon"}:${bookingId ?? "none"}`,
    Boolean(userId) && Boolean(bookingId) && enabled,
    (signal) => listConfidentialNotes(bookingId!, signal),
    "notes",
  );
}

export function usePastoralOfficeMutations() {
  const createSlots = useAsyncMutation(createPastorSlots, {
    onSuccess: () => notifyScheduleChanged(),
  });

  const cancelSlot = useAsyncMutation(cancelPastorSlot, {
    onSettled: () => notifyScheduleChanged(),
  });

  const bookSelf = useAsyncMutation(bookSlotForSelf, {
    onSettled: () => notifyScheduleChanged(),
  });

  const bookOnBehalf = useAsyncMutation(bookSlotOnBehalf, {
    onSettled: () => notifyScheduleChanged(),
  });

  const changeAppointment = useAsyncMutation(changeBooking, {
    onSettled: () => notifyScheduleChanged(),
  });

  const completeAppointment = useAsyncMutation(completeBooking, {
    onSuccess: () => notifyScheduleChanged(),
  });

  const saveNote = useAsyncMutation(saveConfidentialNote, {
    onSuccess: () => {
      notifyNotesChanged();
      notifyScheduleChanged();
    },
  });

  return {
    createSlots,
    cancelSlot,
    bookSelf,
    bookOnBehalf,
    changeAppointment,
    completeAppointment,
    saveNote,
  };
}
