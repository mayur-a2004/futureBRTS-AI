import { useEffect, useState } from 'react';

interface SEOProps {
    title: string;
    description: string;
    keywords?: string;
    ogTitle?: string;
    ogDescription?: string;
    ogImage?: string;
    twitterCard?: string;
    canonicalUrl?: string;
    structuredData?: object;
}

interface GlobalSEOConfig {
    site_title?: string;
    meta_description?: string;
    meta_keywords?: string;
    og_title?: string;
    og_image_url?: string;
    og_description?: string;
    twitter_card?: string;
    twitter_site?: string;
    twitter_creator?: string;
    google_site_verification?: string;
    bing_site_verification?: string;
}

export default function SEO({
    title,
    description,
    keywords,
    ogTitle,
    ogDescription,
    ogImage,
    twitterCard,
    canonicalUrl,
    structuredData
}: SEOProps) {
    const [globalSEO, setGlobalSEO] = useState<GlobalSEOConfig>({});

    useEffect(() => {
        // Update Meta Tags
        const updateMeta = (name: string, content: string, isProperty = false) => {
            let element = document.querySelector(`meta[${isProperty ? 'property' : 'name'}="${name}"]`);
            if (!element) {
                element = document.createElement('meta');
                element.setAttribute(isProperty ? 'property' : 'name', name);
                document.head.appendChild(element);
            }
            element.setAttribute('content', content);
        };

        const updateLink = (rel: string, href: string) => {
            let link: HTMLLinkElement | null = document.querySelector(`link[rel="${rel}"]`);
            if (!link) {
                link = document.createElement('link');
                link.setAttribute('rel', rel);
                document.head.appendChild(link);
            }
            link.setAttribute('href', href);
        };

        // Apply global SEO settings
        const applyGlobalSEO = (config: GlobalSEOConfig) => {
            // Title - use global site title as fallback
            const fullTitle = config.site_title
                ? `${title} | ${config.site_title}`
                : title;
            document.title = fullTitle;

            // Meta tags
            updateMeta('description', config.meta_description || description);
            if (config.meta_keywords || keywords) updateMeta('keywords', config.meta_keywords || keywords || '');

            // Open Graph
            updateMeta('og:title', config.og_title || ogTitle || title, true);
            updateMeta('og:description', config.og_description || ogDescription || description, true);
            if (config.og_image_url || ogImage) updateMeta('og:image', config.og_image_url || ogImage || '', true);
            if (config.site_title) updateMeta('og:site_name', config.site_title, true);
            updateMeta('og:type', 'website', true);
            if (canonicalUrl) updateMeta('og:url', canonicalUrl, true);

            // Twitter Card
            const twitterCardType = config.twitter_card || twitterCard || 'summary_large_image';
            updateMeta('twitter:card', twitterCardType);
            if (config.twitter_site) updateMeta('twitter:site', config.twitter_site);
            if (config.twitter_creator) updateMeta('twitter:creator', config.twitter_creator);
            updateMeta('twitter:title', config.og_title || ogTitle || title);
            updateMeta('twitter:description', config.og_description || ogDescription || description);
            if (config.og_image_url || ogImage) updateMeta('twitter:image', config.og_image_url || ogImage || '');

            // Verification meta tags
            if (config.google_site_verification) {
                updateMeta('google-site-verification', config.google_site_verification);
            }
            if (config.bing_site_verification) {
                updateMeta('msvalidate.01', config.bing_site_verification);
            }

            // Canonical Link
            if (canonicalUrl) {
                updateLink('canonical', canonicalUrl);
            }
        };

        // Fetch global SEO configuration
        const fetchGlobalSEO = async () => {
            try {
                const response = await fetch('/api/landing/config/SEO_SITE_TITLE');
                const data = await response.json();
                if (data.success) {
                    // Fetch all global SEO keys in parallel
                    const keys = [
                        'SEO_SITE_TITLE',
                        'SEO_META_DESCRIPTION',
                        'SEO_META_KEYWORDS',
                        'SEO_OG_TITLE',
                        'SEO_OG_IMAGE_URL',
                        'SEO_OG_DESCRIPTION',
                        'SEO_TWITTER_CARD',
                        'SEO_TWITTER_SITE',
                        'SEO_TWITTER_CREATOR',
                        'SEO_GOOGLE_SITE_VERIFICATION',
                        'SEO_BING_SITE_VERIFICATION'
                    ];

                    const responses = await Promise.all(
                        keys.map(key => fetch(`/api/landing/config/${key}`).then(r => r.json()))
                    );

                    const config: GlobalSEOConfig = {};
                    keys.forEach((key, index) => {
                        if (responses[index]?.success && responses[index]?.value) {
                            const camelKey = key.replace('SEO_', '').toLowerCase().replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
                            (config as any)[camelKey] = responses[index].value;
                        }
                    });

                    setGlobalSEO(config);
                    applyGlobalSEO(config);
                }
            } catch (err) {
                console.warn('Failed to fetch global SEO config:', err);
            }
        };

        fetchGlobalSEO();

        // Fetch dynamic per-page SEO configuration
        const fetchDynamicSEO = async () => {
            try {
                const response = await fetch('/api/landing/config/SEO_PAGES_CONFIG');
                const data = await response.json();
                if (data.success && data.value) {
                    let pagesConfig = data.value;
                    if (typeof pagesConfig === 'string') {
                        pagesConfig = JSON.parse(pagesConfig);
                    }
                    const currentPath = window.location.pathname;
                    if (pagesConfig && pagesConfig[currentPath]) {
                        const custom = pagesConfig[currentPath];
                        if (custom.title) {
                            document.title = custom.title;
                            updateMeta('og:title', custom.title, true);
                            updateMeta('twitter:title', custom.title);
                        }
                        if (custom.description) {
                            updateMeta('description', custom.description);
                            updateMeta('og:description', custom.description, true);
                            updateMeta('twitter:description', custom.description);
                        }
                        if (custom.keywords) {
                            updateMeta('keywords', custom.keywords);
                        }
                        if (custom.ogImage) {
                            updateMeta('og:image', custom.ogImage, true);
                            updateMeta('twitter:image', custom.ogImage);
                        }
                    }
                }
            } catch (err) {
                // Fallback to static
            }
        };
        fetchDynamicSEO();

        // Apply page-specific meta tags (override global)
        document.title = title;
        updateMeta('description', description);
        if (keywords) updateMeta('keywords', keywords);
        if (ogTitle) updateMeta('og:title', ogTitle, true);
        if (ogDescription) updateMeta('og:description', ogDescription, true);
        if (ogImage) updateMeta('og:image', ogImage, true);
        if (twitterCard) updateMeta('twitter:card', twitterCard);

        // Canonical Link
        if (canonicalUrl) {
            updateLink('canonical', canonicalUrl);
        }

        // Structured Data
        if (structuredData) {
            let script = document.querySelector('script[type="application/ld+json"]');
            if (!script) {
                script = document.createElement('script');
                script.setAttribute('type', 'application/ld+json');
                document.head.appendChild(script);
            }
            script.textContent = JSON.stringify(structuredData);
        }

    }, [title, description, keywords, ogTitle, ogDescription, ogImage, twitterCard, canonicalUrl, structuredData, globalSEO]);

    return null;
}
