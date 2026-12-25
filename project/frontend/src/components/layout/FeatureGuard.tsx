import React from 'react';
import { useAuth } from '../../context/AuthContext';

/**
 * FeatureGuard wraps content (or a route) that should only be visible when specific features are
 * enabled for the logged-in user. Features come from /api/auth/me via `useAuth().enabledFeatures`.
 *
 * Usage:
 *   <FeatureGuard features={['live-classes']}>
 *     <LiveClassesPage />
 *   </FeatureGuard>
 *
 *   <FeatureGuard features={['videos']} fallbackLabel="Disabled by your School / Admin">
 *     <CustomDisabledScreen />
 *   </FeatureGuard>
 *
 * When the feature is disabled, children are hidden and a clean "Disabled by your School / Admin"
 * screen is shown instead — this is what a user sees on direct URL access to a disabled feature.
 */
export interface FeatureGuardProps {
  features: string[] | string;
  children: React.ReactNode;
  fallbackLabel?: string;
  fallbackChildren?: React.ReactNode;
}

export const FeatureGuard: React.FC<FeatureGuardProps> = ({
  features,
  children,
  fallbackLabel = 'Disabled by School/Admin',
  fallbackChildren,
}) => {
  const { user, enabledFeatures } = useAuth();

  const featuresArray = Array.isArray(features) ? features : [features];
  const enabled: string[] = enabledFeatures || [];
  const isSuperAdmin = String(user?.role || user?.systemRole || '').toUpperCase() === 'SUPER_ADMIN';

  const hasFeatureAccess =
    isSuperAdmin || featuresArray.every((feature) => enabled.includes(feature));

  if (hasFeatureAccess) {
    return <>{children}</>;
  }

  const fallback =
    fallbackChildren ?? (
      <>
        <p className="text-slate-400 mt-1">This feature is currently disabled by your school or administrator.</p>
      </>
    );

  return (
    <div className="p-6 rounded-2xl border border-slate-700 bg-[#0F172A] text-center">
      <span className="font-bold text-slate-400">{fallbackLabel}</span>
      {fallback}
    </div>
  );
};

export default FeatureGuard;
