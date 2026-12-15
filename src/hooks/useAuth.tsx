import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User as SupabaseUser, SupabaseClient } from '@supabase/supabase-js';
import {
  authService,
  getSupabaseClient,
  initSupabaseClient,
  isSupabaseConfigured as initialSupabaseConfigured,
  UserProfile as SupabaseUserProfile,
} from '../lib/supabase';
import { ApiError, apiFetch } from '../lib/api';
import {
  PASSWORD_RECOVERY_INVALID_MESSAGE,
  isRecoverySession,
} from '../lib/authRecovery';
import { DeliveryPartnerRecord, TenantRecord, UserProfile } from '../types/platform';

function mapSupabaseRoleToPlatformRole(
  role?: string | null
): 'platform_owner' | 'super_admin' | 'business_owner' | 'staff' | 'delivery_partner' | 'customer' {
  const r = (role || 'customer').toLowerCase();
  // The browser never grants Owner from a profile string. /api/me is the only
  // source of the server-verified isPlatformOwner flag.
  if (r === 'platform_owner') return 'customer';
  if (r === 'super_admin' || r === 'admin') return 'super_admin';
  if (r === 'shop_owner' || r === 'business_owner' || r === 'business_manager') return 'business_owner';
  if (r === 'delivery_boy' || r === 'delivery_partner') return 'delivery_partner';
  if (r === 'support_agent' || r === 'staff' || r === 'business_staff' || r === 'platform_staff') return 'staff';
  return 'customer';
}

function buildFallbackProfile(
  sbUser: SupabaseUser,
  profileRow?: { full_name?: string | null; role?: string | null; created_at?: string | null } | null
): UserProfile {
  return {
    id: 1,
    uid: sbUser.id,
    email: sbUser.email || '',
    name: String(
      profileRow?.full_name ||
        sbUser.user_metadata?.full_name ||
        sbUser.email?.split('@')[0] ||
        'Customer'
    ),
    phone: String(sbUser.user_metadata?.phone || ''),
    role: mapSupabaseRoleToPlatformRole(profileRow?.role || sbUser.user_metadata?.role),
    preferredLang: 'en',
    savedAddressesJson: '[]',
    createdAt: profileRow?.created_at || sbUser.created_at || new Date().toISOString(),
  };
}

interface AuthContextValue {
  supabaseUser: SupabaseUser | null;
  session: Session | null;
  isSupabaseConfigured: boolean;
  profile: UserProfile | null;
  ownedTenants: TenantRecord[];
  /** Server-verified tenant IDs the user actually owns; excludes delegated staff. */
  ownerWorkspaceTenantIds: string[];
  deliveryProfiles: DeliveryPartnerRecord[];
  /** Server-computed from active tenant_memberships; never inferred from role alone. */
  deliveryEligible: boolean;
  /** Server-computed from the singleton platform_owner D1 row. */
  isPlatformOwner: boolean;
  loading: boolean;
  authError: string | null;
  authModalOpen: boolean;
  authModalMode: 'signin' | 'register' | 'verify_bo_email' | 'verify_bo_sms' | 'register_bo' | 'forgot' | 'reset_password';
  openAuthModal: (mode?: 'signin' | 'register' | 'forgot' | 'reset_password') => void;
  closeAuthModal: () => void;
  /** Opens the Supabase Auth modal (kept under signInWithGoogle name for UI component compatibility) */
  signInWithGoogle: () => Promise<void>;
  handleSupabaseAuthSuccess: (sbProfile: SupabaseUserProfile) => Promise<{ isPlatformOwner: boolean }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<{ isPlatformOwner: boolean }>;
}

const AuthContext = createContext<AuthContextValue>({
  supabaseUser: null,
  session: null,
  isSupabaseConfigured: initialSupabaseConfigured,
  profile: null,
  ownedTenants: [],
  ownerWorkspaceTenantIds: [],
  deliveryProfiles: [],
  deliveryEligible: false,
  isPlatformOwner: false,
  loading: true,
  authError: null,
  authModalOpen: false,
  authModalMode: 'signin',
  openAuthModal: () => {},
  closeAuthModal: () => {},
  signInWithGoogle: async () => {},
  handleSupabaseAuthSuccess: async () => ({ isPlatformOwner: false }),
  logout: async () => {},
  refreshProfile: async () => ({ isPlatformOwner: false }),
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Detect recovery hash IMMEDIATELY at page load, before any Supabase initialization.
  // This must run synchronously during render to catch the hash before it's consumed.
  const [recoveryHashDetected, setRecoveryHashDetected] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.location.hash.includes('type=recovery');
    }
    return false;
  });

  const [supabaseUser, setSupabaseUser] = useState<SupabaseUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [supabaseReady, setSupabaseReady] = useState<boolean>(initialSupabaseConfigured);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [ownedTenants, setOwnedTenants] = useState<TenantRecord[]>([]);
  const [ownerWorkspaceTenantIds, setOwnerWorkspaceTenantIds] = useState<string[]>([]);
  const [deliveryProfiles, setDeliveryProfiles] = useState<DeliveryPartnerRecord[]>([]);
  const [deliveryEligible, setDeliveryEligible] = useState(false);
  const [isPlatformOwner, setIsPlatformOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'register' | 'forgot' | 'reset_password'>('signin');

  const syncUserFromSession = useCallback(async (activeSession: Session | null): Promise<{ isPlatformOwner: boolean }> => {
    setSession(activeSession);
    setSupabaseUser(activeSession?.user || null);

    const client = getSupabaseClient();
    if (!activeSession?.user || !client) {
      setProfile(null);
      setOwnedTenants([]);
      setOwnerWorkspaceTenantIds([]);
      setDeliveryProfiles([]);
      setDeliveryEligible(false);
      setIsPlatformOwner(false);
      return { isPlatformOwner: false };
    }

    const sbUser = activeSession.user;

    // 1. Read verified role directly from Supabase public.profiles (preserves existing GitHub RBAC)
    let sbProfileRow: { full_name?: string | null; role?: string | null; created_at?: string | null } | null = null;
    try {
      const { data } = await client
        .from('profiles')
        .select('id, full_name, role, created_at')
        .eq('id', sbUser.id)
        .single();
      sbProfileRow = data || null;
    } catch {
      sbProfileRow = null;
    }

    const mappedProfile = buildFallbackProfile(sbUser, sbProfileRow);

    // 2. Hydrate owned websites & delivery profiles from Cloudflare D1 /api/me (graceful fallback)
    try {
      const data = await apiFetch<{
        user?: UserProfile;
        ownedTenants?: TenantRecord[];
        ownerWorkspaceTenantIds?: string[];
        deliveryProfiles?: DeliveryPartnerRecord[];
        deliveryEligible?: boolean;
        isPlatformOwner?: boolean;
      }>('/api/me');
      const verifiedOwner = data.isPlatformOwner === true;
      setProfile(data.user || mappedProfile);
      setOwnedTenants(data.ownedTenants || []);
      setOwnerWorkspaceTenantIds(data.ownerWorkspaceTenantIds || []);
      setDeliveryProfiles(data.deliveryProfiles || []);
      setDeliveryEligible(data.deliveryEligible === true);
      setIsPlatformOwner(verifiedOwner);
      setAuthError(null);
      return { isPlatformOwner: verifiedOwner };
    } catch (err) {
      const status =
        err instanceof ApiError
          ? err.status
          : typeof (err as { status?: unknown })?.status === 'number'
            ? (err as { status: number }).status
            : null;
      if (status === 401 || status === 403) {
        // Never leave a client-side fallback profile active when /api/me explicitly rejects
        // the session or account; checkout would otherwise misreport the visitor as signed in.
        setProfile(null);
        setOwnedTenants([]);
        setOwnerWorkspaceTenantIds([]);
        setDeliveryProfiles([]);
        setDeliveryEligible(false);
        setIsPlatformOwner(false);
        authService.logout();
        setAuthError(err instanceof Error ? err.message : 'Your session has expired. Please sign in again.');
        if (status === 401) {
          setSession(null);
          setSupabaseUser(null);
          client.auth.signOut().catch(() => {});
        }
        return { isPlatformOwner: false };
      }

      // Even if /api/me is unreachable in local static preview, keep verified Supabase profile active.
      // Delivery access stays closed because eligibility is server-verified.
      setProfile(mappedProfile);
      setOwnedTenants([]);
      setOwnerWorkspaceTenantIds([]);
      setDeliveryProfiles([]);
      setDeliveryEligible(false);
      setIsPlatformOwner(false);
      return { isPlatformOwner: false };
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<{ isPlatformOwner: boolean }> => {
    const client = getSupabaseClient() || (await initSupabaseClient());
    if (!client) {
      setProfile(null);
      setOwnedTenants([]);
      setOwnerWorkspaceTenantIds([]);
      setDeliveryProfiles([]);
      setDeliveryEligible(false);
      setIsPlatformOwner(false);
      return { isPlatformOwner: false };
    }
    setSupabaseReady(true);
    const { data } = await client.auth.getSession();
    return syncUserFromSession(data.session);
  }, [syncUserFromSession]);

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | null = null;

    // If recovery hash was detected at page load, we need to ensure the modal opens
    // even if Supabase session detection has timing issues.
    const handleRecoveryHash = async (client: SupabaseClient | null) => {
      if (!recoveryHashDetected) return;
      
      // Wait a tick for Supabase to process the hash and establish session
      await new Promise(resolve => setTimeout(resolve, 0));
      
      if (!mounted) return;
      
      // Check if Supabase has a recovery session
      if (client) {
        try {
          const { data } = await client.auth.getSession();
          if (data.session && isRecoverySession(data.session)) {
            setAuthError(null);
            setAuthModalMode('reset_password');
            setAuthModalOpen(true);
            return;
          }
        } catch {
          // Ignore errors, fall through to hash-based detection
        }
      }
      
      // Fallback: if hash indicates recovery but no session yet, force modal open
      // The completePasswordRecovery will verify the session when user submits
      setAuthError(null);
      setAuthModalMode('reset_password');
      setAuthModalOpen(true);
    };

    initSupabaseClient()
      .then(async (client) => {
        if (!mounted) return;
        if (!client) {
          setSupabaseReady(false);
          setLoading(false);
          // Still handle recovery hash even if Supabase not configured
          await handleRecoveryHash(null);
          return;
        }
        setSupabaseReady(true);

        try {
          const { data } = await client.auth.getSession();
          if (mounted) {
            await syncUserFromSession(data.session);
            // Only open the reset password modal when the page was actually reached
            // through a recovery link. A normal signed-in visitor has a valid session
            // too, so a session alone must never be treated as a recovery session.
            if (data.session && recoveryHashDetected && isRecoverySession(data.session)) {
              setAuthError(null);
              setAuthModalMode('reset_password');
              setAuthModalOpen(true);
            }
          }
        } catch {
          // Session lookup failed; continue cleanly
        } finally {
          if (mounted) setLoading(false);
        }

        // Handle recovery hash after listener is attached
        await handleRecoveryHash(client);

        const { data: listener } = client.auth.onAuthStateChange(async (event, nextSession) => {
          if (!mounted) return;

          const hashIndicatesRecovery = typeof window !== 'undefined' &&
            window.location.hash.includes('type=recovery');

          // Only treat the session as a recovery session when Supabase explicitly
          // signals PASSWORD_RECOVERY or the recovery hash is present in the URL,
          // AND a usable session actually exists. A normal INITIAL_SESSION for an
          // already signed-in visitor must never open the "Set New Password" modal
          // or sign the visitor out.
          const passwordRecoveryEvent = event === 'PASSWORD_RECOVERY';
          const isRecovery =
            isRecoverySession(nextSession) && (passwordRecoveryEvent || hashIndicatesRecovery);

          if (isRecovery) {
            setAuthError(null);
            setAuthModalMode('reset_password');
            setAuthModalOpen(true);
          } else if (passwordRecoveryEvent) {
            // Supabase reported a recovery event without a usable session.
            setAuthError(PASSWORD_RECOVERY_INVALID_MESSAGE);
            setAuthModalMode('signin');
            setAuthModalOpen(false);
          }

          await syncUserFromSession(nextSession);
          setLoading(false);
        });
        unsubscribe = () => listener.subscription.unsubscribe();
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
      if (unsubscribe) unsubscribe();
    };
  }, [syncUserFromSession, recoveryHashDetected]);

  const openAuthModal = useCallback((mode: 'signin' | 'register' | 'forgot' | 'reset_password' = 'signin') => {
    setAuthError(null);
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalMode('signin');
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthModalMode('signin');
    setAuthModalOpen(true);
  }, []);

  const handleSupabaseAuthSuccess = useCallback(
    async (sbProfile: SupabaseUserProfile): Promise<{ isPlatformOwner: boolean }> => {
      setProfile({
        id: 1,
        uid: sbProfile.id,
        email: sbProfile.email,
        name: sbProfile.full_name,
        phone: sbProfile.phone,
        role: mapSupabaseRoleToPlatformRole(sbProfile.role),
        preferredLang: 'en',
        savedAddressesJson: '[]',
        createdAt: sbProfile.created_at,
      });
      setAuthModalOpen(false);
      setAuthModalMode('signin');
      return refreshProfile();
    },
    [refreshProfile]
  );

  const logout = useCallback(async () => {
    const client = getSupabaseClient();
    try {
      if (client) {
        await client.auth.signOut();
      }
    } catch (error) {
      // Remote sign-out can fail on a network error. Local auth state must
      // still be cleared so the UI never keeps a stale signed-in session.
      console.error('Supabase signOut failed; clearing local session anyway.', error);
    } finally {
      authService.logout();
      setSession(null);
      setSupabaseUser(null);
      setProfile(null);
      setOwnedTenants([]);
      setOwnerWorkspaceTenantIds([]);
      setDeliveryProfiles([]);
      setDeliveryEligible(false);
      setIsPlatformOwner(false);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        supabaseUser,
        session,
        isSupabaseConfigured: supabaseReady,
        profile,
        ownedTenants,
        ownerWorkspaceTenantIds,
        deliveryProfiles,
        deliveryEligible,
        isPlatformOwner,
        loading,
        authError,
        authModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        signInWithGoogle,
        handleSupabaseAuthSuccess,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  return useContext(AuthContext);
}
