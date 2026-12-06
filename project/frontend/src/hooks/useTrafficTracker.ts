
import { useEffect } from 'react';


export const useTrafficTracker = () => {
    useEffect(() => {
        const track = async () => {
            try {
                // Get basic info
                const ua = navigator.userAgent;
                const path = window.location.pathname;
                const referrer = document.referrer;

                // Detect device/OS/etc
                const browser = ua.includes('Chrome') ? 'Chrome' : ua.includes('Firefox') ? 'Firefox' : 'Other';
                const os = ua.includes('Windows') ? 'Windows' : ua.includes('Mac') ? 'MacOS' : 'Other';
                const device = /Mobile|Android|iPhone/i.test(ua) ? 'mobile' : 'desktop';

                // Report to Admin Nexus
                // the public, rate-limited visit counter (the admin API needs an admin login)
                await fetch('/api/visitor/track', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        browser,
                        os,
                        device,
                        path,
                        referrer,
                    })
                });
            } catch (err) {
                console.warn('Traffic Nexus Reporting Inhibited');
            }
        };

        track();
    }, []);
};
