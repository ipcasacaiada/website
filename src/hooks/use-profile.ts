import { useAuth } from "@/contexts/AuthContext";

export function useProfile() {
  const { profile, loading } = useAuth();

  return {
    data: profile,
    isLoading: loading,
  };
}
