'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { LandingPage } from '@/components/landing/LandingPage';
import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';

export default function HomePage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'unauthenticated' && pathname !== '/auth') {
      router.push('/auth');
    } else if (status === 'authenticated' && pathname === '/auth') {
      router.push('/dashboard');
    }
  }, [status, pathname, router]);

  if (status === 'loading') {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary border-t-transparent"></div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return <LandingPage />;
  }

  // Check onboarding status
  const onboardingComplete = session?.user?.onboardingCompleted;

  if (!onboardingComplete) {
    return <OnboardingFlow />;
  }

  return <DashboardLayout />;
}