'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { Zap, GraduationCap, Code, BarChart3, Sparkles, ArrowRight, CheckCircle, Users, Shield, Globe, Brain, Rocket, Target, Layers } from 'lucide-react';
import { cn } from '@/lib/utils';

const features = [
  {
    icon: GraduationCap,
    title: 'Adaptive Learning',
    description: 'AI tutor that adapts to your pace, style, and level. Covers CBSE, GSEB, JEE, NEET, and custom roadmaps.',
    color: 'text-blue-500',
  },
  {
    icon: Sparkles,
    title: 'Universal Personas',
    description: 'From age 5 to 100. Child, Student, Adult, Senior, Expert modes with adaptive complexity and language support.',
    color: 'text-purple-500',
  },
  {
    icon: Brain,
    title: 'Science-Backed Learning',
    description: 'IRT-based mastery tracking, SM-2 spaced repetition, adaptive CAT exams, and viva evaluations.',
    color: 'text-green-500',
  },
  {
    icon: Users,
    title: 'Social Learning',
    description: 'Quiz battles, class tournaments, peer practice, and teacher-led class battles with ERP sync.',
    color: 'text-orange-500',
  },
  {
    icon: Code,
    title: 'Production Code Generator',
    description: 'Build SaaS, Marketplace, FinTech, EdTech apps with Next.js 15, tRPC, K8s, CI/CD, tests, and one-click deploy.',
    color: 'text-indigo-500',
  },
  {
    icon: BarChart3,
    title: 'Business Intelligence',
    description: 'Meta/Google Ads generator, competitor watch, revenue forecasting, churn prediction, funding probability.',
    color: 'text-red-500',
  },
  {
    icon: Layers,
    title: 'Unified Workspace',
    description: 'Chat canvas with split-pane, Obsidian-style notes, interactive charts, image generation, code execution.',
    color: 'text-pink-500',
  },
  {
    icon: Globe,
    title: 'Real-Time Data',
    description: 'Live news, YouTube search, web scraping, financial tickers, ERP integration for school data.',
    color: 'text-cyan-500',
  },
  {
    icon: Shield,
    title: 'Enterprise Security',
    description: 'OIDC/PKCE auth, MFA, RBAC, audit logs, DPDP/GDPR compliance, encrypted tokens, rate limiting.',
    color: 'text-gray-500',
  },
];

const stats = [
  { value: '10K+', label: 'Active Learners' },
  { value: '50K+', label: 'Questions Answered' },
  { value: '500+', label: 'Projects Built' },
  { value: '99.9%', label: 'Uptime SLA' },
];

export function LandingPage() {
  const [isLoading, setIsLoading] = useState(false);

  const handleSignIn = async (provider: 'google' | 'github') => {
    setIsLoading(true);
    await signIn(provider, { callbackUrl: '/dashboard' });
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <Zap className="h-8 w-8 text-primary" />
              <span className="font-bold text-xl">Future OS</span>
            </div>
            <div className="hidden md:flex items-center gap-8">
              <a href="#features" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Features</a>
              <a href="#stats" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Stats</a>
              <a href="#about" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">About</a>
            </div>
            <div className="flex items-center gap-4">
              <button onClick={() => handleSignIn('google')} className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                Sign in
              </button>
              <button onClick={() => handleSignIn('google')} className="px-6 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors">
                Get Started
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-4xl mx-auto mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
              <Zap className="h-4 w-4" />
              <span>Future OS v2.0 — Universal Learning & Building Platform</span>
            </div>
            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight mb-6 bg-gradient-to-r from-primary via-purple-600 to-pink-600 bg-clip-text text-transparent">
              Learn. Build. Grow.
            </h1>
            <p className="text-xl sm:text-2xl text-muted-foreground max-w-3xl mx-auto mb-10 leading-relaxed">
              The universal AI platform for students, builders, and businesses.
              Adaptive learning for ages 5-100, production code generation, and business intelligence — all in one unified workspace.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <button onClick={() => handleSignIn('google')} className="group px-8 py-4 text-lg font-semibold bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-all shadow-lg hover:shadow-xl">
                <span className="flex items-center gap-2">
                  Start Free
                  <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </span>
              </button>
              <button className="px-8 py-4 text-lg font-semibold bg-card border border-border rounded-xl hover:bg-accent transition-all" onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}>
                Explore Features
              </button>
            </div>
          </div>

          {/* Stats */}
          <div id="stats" className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-16">
            {stats.map((stat, i) => (
              <div key={i} className="text-center p-6 bg-card border border-border rounded-2xl hover:border-primary/50 transition-colors">
                <div className="text-4xl sm:text-5xl font-bold bg-gradient-to-r from-primary to-purple-600 bg-clip-text text-transparent mb-2">
                  {stat.value}
                </div>
                <div className="text-muted-foreground font-medium">{stat.label}</div>
              </div>
            ))}
          </div>

          {/* Trust indicators */}
          <div className="flex flex-wrap items-center justify-center gap-8 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span>No credit card required</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span>14-day free trial</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span>Cancel anytime</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span>DPDP/GDPR compliant</span>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-20 px-4 sm:px-6 lg:px-8 bg-muted/30">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl font-bold mb-4">Everything you need in one platform</h2>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Nine powerful modules unified in a single workspace with shared context, real-time collaboration, and real-time data.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, i) => (
              <div key={i} className="group p-6 bg-card border border-border rounded-2xl hover:border-primary/50 hover:shadow-xl transition-all duration-300">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                  <feature.icon className={cn('h-7 w-7', feature.color)} />
                </div>
                <h3 className="text-xl font-bold mb-2">{feature.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl font-bold mb-4">How it works</h2>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              From onboarding to mastery — a seamless journey for every persona.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              { step: 1, title: 'Discover Your Persona', description: 'AI detects your age, role, and goals. Child, Student, Adult, Senior, or Expert — each gets a tailored experience.' },
              { step: 2, title: 'Personalized Workspace', description: 'Your chat canvas adapts: split-pane for artifacts, Obsidian notes, progress trees, interactive charts.' },
              { step: 3, title: 'Learn, Build, Analyze', description: 'Tutor chat, quiz battles, adaptive exams, code generation, marketing campaigns — all with real-time data.' },
            ].map((step, i) => (
              <div key={i} className="relative p-6 bg-card border border-border rounded-2xl">
                <div className="absolute -top-4 left-4 w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold">
                  {step.step}
                </div>
                <div className="pl-12 pt-4">
                  <h3 className="text-xl font-bold mb-2">{step.title}</h3>
                  <p className="text-muted-foreground">{step.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-r from-primary via-purple-600 to-pink-600 rounded-3xl mx-4 sm:mx-8 lg:mx-16">
        <div className="max-w-4xl mx-auto text-center text-white">
          <h2 className="text-4xl sm:text-5xl font-bold mb-6">Ready to start your journey?</h2>
          <p className="text-xl text-primary-foreground/80 mb-8 max-w-2xl mx-auto">
            Join thousands of learners, builders, and businesses already using Future OS.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button onClick={() => handleSignIn('google')} className="group px-8 py-4 text-lg font-semibold bg-white text-primary rounded-xl hover:bg-gray-100 transition-all shadow-lg hover:shadow-xl">
              <span className="flex items-center gap-2">
                Get Started Free
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </span>
            </button>
            <button className="px-8 py-4 text-lg font-semibold border-2 border-white/30 rounded-xl hover:bg-white/10 transition-all">
              Watch Demo
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-4 sm:px-6 lg:px-8 border-t border-border">
        <div className="max-w-7xl mx-auto">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Zap className="h-8 w-8 text-primary" />
                <span className="font-bold text-xl">Future OS</span>
              </div>
              <p className="text-muted-foreground text-sm mb-4">
                Universal AI platform for learning, building, and business intelligence.
              </p>
              <div className="flex gap-4">
                <a href="#" className="text-muted-foreground hover:text-foreground transition-colors">Twitter</a>
                <a href="#" className="text-muted-foreground hover:text-foreground transition-colors">GitHub</a>
                <a href="#" className="text-muted-foreground hover:text-foreground transition-colors">Discord</a>
                <a href="#" className="text-muted-foreground hover:text-foreground transition-colors">LinkedIn</a>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Product</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><a href="#" className="hover:text-foreground transition-colors">Features</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Pricing</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Documentation</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">API Reference</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Changelog</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Company</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><a href="#" className="hover:text-foreground transition-colors">About</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Blog</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Careers</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Press</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Contact</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Legal</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><a href="#" className="hover:text-foreground transition-colors">Privacy Policy</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Terms of Service</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">Cookie Policy</a></li>
                <li><a href="#" className="hover:text-foreground transition-colors">DPDP Compliance</a></li>
              </ul>
            </div>
          </div>
          <div className="pt-8 border-t border-border flex flex-col md:flex-row items-center justify-between">
            <p className="text-sm text-muted-foreground">
              © 2024 Future OS. All rights reserved.
            </p>
            <div className="flex gap-6 text-sm text-muted-foreground">
              <span>Made with ❤️ in India</span>
              <span>DPDP Compliant</span>
              <span>SOC 2 Ready</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}