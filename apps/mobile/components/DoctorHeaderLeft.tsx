import React, { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Href, useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import { ArrowLeft, HeartPulse } from 'lucide-react-native';
import { UyirinaiTheme } from '../constants/theme';

interface HistoryEntry {
  pathname: string;
  params: Record<string, string>;
}

interface DoctorNavHistoryContextValue {
  goBack: (fallbackHref?: Href) => void;
}

const DoctorNavHistoryContext = createContext<DoctorNavHistoryContextValue | undefined>(undefined);

function serializeParams(raw: Record<string, string | string[] | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw || {})) {
    if (key.startsWith('__')) continue;
    if (typeof val === 'string' && val.length > 0) out[key] = val;
    else if (Array.isArray(val) && typeof val[0] === 'string' && val[0].length > 0) out[key] = val[0];
  }
  return out;
}

function sameEntry(a?: HistoryEntry | null, b?: HistoryEntry | null): boolean {
  if (!a || !b) return false;
  if (a.pathname !== b.pathname) return false;
  const keysA = Object.keys(a.params).sort();
  const keysB = Object.keys(b.params).sort();
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k, i) => k === keysB[i] && a.params[k] === b.params[k]);
}

export function DoctorNavHistoryProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useGlobalSearchParams();

  const stackRef = useRef<HistoryEntry[]>([]);
  const currentRef = useRef<HistoryEntry | null>(null);
  const poppingRef = useRef(false);

  useEffect(() => {
    if (!pathname) return;
    const cleanParams = serializeParams(searchParams as Record<string, string | string[] | undefined>);
    const next: HistoryEntry = { pathname, params: cleanParams };

    if (poppingRef.current) {
      poppingRef.current = false;
      currentRef.current = next;
      return;
    }

    if (currentRef.current && !sameEntry(currentRef.current, next)) {
      const top = stackRef.current[stackRef.current.length - 1];
      if (!sameEntry(top, currentRef.current)) {
        stackRef.current = [...stackRef.current.slice(-24), currentRef.current];
      }
    }
    currentRef.current = next;
  }, [pathname, searchParams]);

  const goBack = useCallback(
    (fallbackHref?: Href) => {
      if (stackRef.current.length > 0) {
        const previous = stackRef.current[stackRef.current.length - 1];
        stackRef.current = stackRef.current.slice(0, -1);
        poppingRef.current = true;
        if (Object.keys(previous.params).length > 0) {
          router.replace({ pathname: previous.pathname, params: previous.params } as any);
        } else {
          router.replace(previous.pathname as any);
        }
        return;
      }

      if (router.canGoBack()) {
        router.back();
        return;
      }

      if (fallbackHref) {
        router.replace(fallbackHref);
        return;
      }

      router.replace('/(doctor)' as any);
    },
    [router],
  );

  return (
    <DoctorNavHistoryContext.Provider value={{ goBack }}>
      {children}
    </DoctorNavHistoryContext.Provider>
  );
}

export interface DoctorHeaderLeftProps {
  showBack?: boolean;
  fallbackHref?: Href;
}

/**
 * Consistent top-left Hospital Logo + history-aware Back button for all Doctor Module screens.
 */
export const DoctorHeaderLeft: React.FC<DoctorHeaderLeftProps> = ({
  showBack = false,
  fallbackHref = '/(doctor)' as Href,
}) => {
  const router = useRouter();
  const navHistory = useContext(DoctorNavHistoryContext);

  const handleBack = () => {
    if (navHistory) {
      navHistory.goBack(fallbackHref);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(fallbackHref);
    }
  };

  return (
    <View style={styles.container}>
      <View
        style={styles.logoBadge}
        accessibilityLabel="Uyirinai Multispeciality Hospital"
        accessibilityRole="image"
      >
        <HeartPulse size={18} color={UyirinaiTheme.colors.white} strokeWidth={2.2} />
      </View>

      {showBack && (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={handleBack}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={20} color={UyirinaiTheme.colors.primaryDark} strokeWidth={2.4} />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: Platform.OS === 'ios' ? 12 : 10,
    marginRight: 8,
  },
  logoBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
});
