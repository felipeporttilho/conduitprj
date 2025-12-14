import { useEffect, useState } from 'react';
import type { Profile } from '../types/jobs';

type ProfileResult = {
  profile: Profile | null;
  loading: boolean;
};

export function useUserProfile(enabled: boolean) {
  const [state, setState] = useState<ProfileResult>({ profile: null, loading: enabled });

  useEffect(() => {
    console.debug('useUserProfile: driveConnected =', enabled);
    if (!enabled) {
      setState({ profile: null, loading: false });
      return;
    }
    let mounted = true;
    const load = async () => {
      setState((prev) => ({ ...prev, loading: true }));
      try {
        const data = await window.conduit.profile.get();
        console.debug('useUserProfile: profile loaded', data);
        if (mounted) setState({ profile: data, loading: false });
      } catch (error) {
        console.error('Falha ao carregar perfil', error);
        if (mounted) setState({ profile: null, loading: false });
      }
    };
    void load();
    return () => {
      mounted = false;
    };
  }, [enabled]);

  return state;
}
