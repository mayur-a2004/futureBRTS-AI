'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { trpc } from '@/lib/trpc';
import { Zap, ArrowRight, ArrowLeft, Check, User, Target, Brain, GraduationCap, Briefcase, Palette, Globe, Settings, Sparkles, Heart, Music, Code, BookOpen } from 'lucide-react';
import { cn } from '@/lib/utils';

const steps = [
  { id: 'welcome', title: 'Welcome to Future OS', icon: Zap },
  { id: 'persona', title: 'Discover Your Persona', icon: User },
  { id: 'goals', title: 'Set Your Goals', icon: Target },
  { id: 'interests', title: 'Choose Your Interests', icon: Sparkles },
  { id: 'preferences', title: 'Customize Experience', icon: Settings },
  { id: 'complete', title: 'You\'re Ready!', icon: Check },
];

const personaOptions = [
  { id: 'CHILD', label: 'Child (5-12)', description: 'Simple, visual, gamified learning with stories and emojis', icon: Heart, color: 'text-purple-500' },
  { id: 'STUDENT', label: 'Student (13-22)', description: 'Exam-focused, structured learning with spaced repetition', icon: GraduationCap, color: 'text-blue-500' },
  { id: 'ADULT', label: 'Adult (23-60)', description: 'Practical, ROI-focused learning for career growth', icon: Briefcase, color: 'text-green-500' },
  { id: 'SENIOR', label: 'Senior (60+)', description: 'Clear, patient, voice-first with large text', icon: User, color: 'text-amber-500' },
  { id: 'EXPERT', label: 'Expert', description: 'Technical, dense, no guardrails — full control', icon: Brain, color: 'text-red-500' },
];

const goalOptions = [
  { id: 'exams', label: 'Ace Exams', description: 'Board exams, JEE, NEET, Olympiads', icon: GraduationCap },
  { id: 'skills', label: 'Learn Skills', description: 'Coding, languages, design, marketing', icon: Code },
  { id: 'career', label: 'Career Growth', description: 'Promotions, switching roles, leadership', icon: Briefcase },
  { id: 'hobby', label: 'Personal Interest', description: 'Curiosity-driven learning for fun', icon: Heart },
  { id: 'teaching', label: 'Teach Others', description: 'Create content, tutor, mentor', icon: BookOpen },
  { id: 'business', label: 'Build Business', description: 'Startups, marketing, product strategy', icon: Sparkles },
];

const interestOptions = [
  { id: 'math', label: 'Mathematics', icon: Brain },
  { id: 'physics', label: 'Physics', icon: Atom },
  { id: 'chemistry', label: 'Chemistry', icon: FlaskConical },
  { id: 'biology', label: 'Biology', icon: Dna },
  { id: 'programming', label: 'Programming', icon: Code },
  { id: 'design', label: 'Design & UI/UX', icon: Palette },
  { id: 'marketing', label: 'Marketing', icon: Megaphone },
  { id: 'finance', label: 'Finance', icon: DollarSign },
  { id: 'languages', label: 'Languages', icon: Globe },
  { id: 'history', label: 'History', icon: BookOpen },
  { id: 'geography', label: 'Geography', icon: MapPin },
  { id: 'arts', label: 'Arts & Music', icon: Music },
  { id: 'health', label: 'Health & Fitness', icon: Heart },
];

import { Atom, FlaskConical, Dna, Megaphone, DollarSign, MapPin } from 'lucide-react';

export function OnboardingFlow() {
  const router = useRouter();
  const { data: session } = useSession();
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState({
    persona: 'STUDENT' as const,
    age: null as number | null,
    goals: [] as string[],
    interests: [] as string[],
    language: 'EN',
    complexity: 'STANDARD',
    notifications: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateProfile = trpc.auth.updateProfile.useMutation();

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      await updateProfile.mutateAsync({
        persona: formData.persona,
        age: formData.age,
        language: formData.language,
        complexity: formData.complexity,
        onboardingCompleted: true,
      });

      // Update user metadata with goals and interests
      // This would be stored in MongoDB user profile

      router.push('/dashboard');
    } catch (error) {
      console.error('Onboarding failed:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentStepData = steps[currentStep];
  const progress = ((currentStep + 1) / steps.length) * 100;

  return (
    <div className="min-h-screen bg-background flex">
      {/* Progress indicator */}
      <div className="fixed top-0 left-0 right-0 h-2 bg-muted z-40">
        <div
          className="h-full bg-primary transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="flex min-h-screen pt-4">
        {/* Side progress indicator */}
        <div className="hidden lg:flex flex-col items-center justify-center w-16 py-8">
          <div className="flex flex-col items-center gap-4 h-full">
            {steps.map((step, i) => (
              <div key={step.id} className={cn(
                'flex flex-col items-center gap-1 transition-all duration-300',
                i === currentStep ? 'opacity-100 scale-110' : 'opacity-50'
              )}>
                <div className={cn(
                  'w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all',
                  i <= currentStep ? 'bg-primary border-primary text-primary-foreground' : 'bg-muted border-muted text-muted-foreground'
                )}>
                  <step.icon className="h-5 w-5" />
                </div>
                <span className="text-xs text-center font-medium mt-1 max-w-[5ch]">
                  {step.title}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Main content */}
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="w-full max-w-2xl mx-auto">
            {/* Progress bar (mobile) */}
            <div className="lg:hidden mb-8">
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground mt-2">
                <span>Step {currentStep + 1} of {steps.length}</span>
                <span>{Math.round(progress)}%</span>
              </div>
            </div>

            {/* Step content */}
            <div className="bg-card border border-border rounded-2xl p-8 shadow-lg">
              <div className="text-center mb-8">
                <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <currentStepData.icon className="h-8 w-8 text-primary" />
                </div>
                <h1 className="text-3xl font-bold">{currentStepData.title}</h1>
                <p className="text-muted-foreground mt-2">
                  {currentStep === 0 && "Let's personalize your Future OS experience"}
                  {currentStep === 1 && "Choose the persona that best matches you"}
                  {currentStep === 2 && "What do you want to achieve?"}
                  {currentStep === 3 && "Select topics you're passionate about"}
                  {currentStep === 4 && "Fine-tune your experience"}
                  {currentStep === 5 && "You're all set to start your journey!"}
                </p>
              </div>

              {/* Step content */}
              <div className="space-y-6">
                {currentStep === 0 && (
                  <div className="text-center">
                    <div className="w-24 h-24 mx-auto mb-6 rounded-2xl bg-primary/10 flex items-center justify-center">
                      <Zap className="h-12 w-12 text-primary" />
                    </div>
                    <h2 className="text-2xl font-bold mb-4">Welcome to Future OS</h2>
                    <p className="text-muted-foreground max-w-md mx-auto">
                      We'll personalize your experience in just a few steps.
                      Future OS adapts to your age, goals, and learning style —
                      whether you're 5 or 100.
                    </p>
                    <div className="mt-8 grid md:grid-cols-3 gap-4 text-center">
                      {[
                        { icon: User, label: '5 Personas', desc: 'Child to Expert' },
                        { icon: GraduationCap, label: 'Smart Learning', desc: 'IRT + SM-2' },
                        { icon: Code, label: 'Build & Learn', desc: 'Unified workspace' },
                      ].map((item, i) => (
                        <div key={i} className="p-4 bg-muted/50 rounded-xl">
                          <item.icon className="h-6 w-6 mx-auto text-primary mb-2" />
                          <p className="font-medium">{item.label}</p>
                          <p className="text-xs text-muted-foreground">{item.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {currentStep === 1 && (
                  <div>
                    <p className="text-center text-muted-foreground mb-6">
                      Select the persona that best matches you. This affects how content is presented, complexity level, and interaction style.
                    </p>
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {personaOptions.map((persona) => (
                        <button
                          key={persona.id}
                          onClick={() => setFormData(prev => ({ ...prev, persona: persona.id as any }))}
                          className={cn(
                            'p-4 rounded-xl border-2 transition-all text-left',
                            formData.persona === persona.id
                              ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                              : 'border-border hover:border-primary/50 hover:bg-accent/50'
                          )}
                        >
                          <div className="flex items-center gap-3 mb-2">
                            <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', persona.color + ' bg-opacity-10')}>
                              <persona.icon className="h-5 w-5" />
                            </div>
                            <div>
                              <p className="font-medium">{persona.label}</p>
                              <p className="text-sm text-muted-foreground">{persona.description}</p>
                            </div>
                          </div>
                          {formData.persona === persona.id && (
                            <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs">
                              <Check className="h-4 w-4" />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {currentStep === 2 && (
                  <div>
                    <p className="text-center text-muted-foreground mb-6">
                      Select all goals that apply. You can choose multiple — we'll prioritize based on your selections.
                    </p>
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {goalOptions.map((goal) => (
                        <button
                          key={goal.id}
                          onClick={() => setFormData(prev => ({
                            ...prev,
                            goals: prev.goals.includes(goal.id)
                              ? prev.goals.filter(g => g !== goal.id)
                              : [...prev.goals, goal.id]
                          }))}
                          className={cn(
                            'p-4 rounded-xl border-2 transition-all text-left',
                            formData.goals.includes(goal.id)
                              ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                              : 'border-border hover:border-primary/50 hover:bg-accent/50'
                          )}
                        >
                          <div className="flex items-center gap-3 mb-2">
                            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                              <goal.icon className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                              <p className="font-medium">{goal.label}</p>
                              <p className="text-sm text-muted-foreground">{goal.description}</p>
                            </div>
                          </div>
                          {formData.goals.includes(goal.id) && (
                            <Check className="h-5 w-5 text-primary absolute top-2 right-2" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {currentStep === 3 && (
                  <div>
                    <p className="text-center text-muted-foreground mb-6">
                      Select topics you're interested in. This helps us recommend relevant content, practice problems, and learning paths.
                    </p>
                    <div className="grid md:grid-cols-3 lg:grid-cols-4 gap-3">
                      {interestOptions.map((interest) => (
                        <button
                          key={interest.id}
                          onClick={() => setFormData(prev => ({
                            ...prev,
                            interests: prev.interests.includes(interest.id)
                              ? prev.interests.filter(i => i !== interest.id)
                              : [...prev.interests, interest.id]
                          }))}
                          className={cn(
                            'p-3 rounded-xl border-2 transition-all text-center',
                            formData.interests.includes(interest.id)
                              ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                              : 'border-border hover:border-primary/50 hover:bg-accent/50'
                          )}
                        >
                          <div className="w-10 h-10 mx-auto mb-2 rounded-xl bg-primary/10 flex items-center justify-center">
                            <interest.icon className="h-5 w-5 text-primary" />
                          </div>
                          <p className="text-sm font-medium">{interest.label}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {currentStep === 4 && (
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-medium mb-2">Preferred Language</label>
                      <select
                        value={formData.language}
                        onChange={(e) => setFormData(prev => ({ ...prev, language: e.target.value }))}
                        className="w-full px-4 py-3 border border-border rounded-xl focus:ring-2 focus:ring-ring focus:border-ring"
                      >
                        <option value="EN">English</option>
                        <option value="HI">Hindi (हिंदी)</option>
                        <option value="GU">Gujarati (ગુજરાતી)</option>
                        <option value="MR">Marathi (मराठी)</option>
                        <option value="BN">Bengali (বাংলা)</option>
                        <option value="TA">Tamil (தமிழ்)</option>
                        <option value="TE">Telugu (తెలుగు)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">Complexity Level</label>
                      <div className="grid md:grid-cols-4 gap-3">
                        {[
                          { id: 'SIMPLE', label: 'Simple', desc: 'Minimal text, visual-heavy' },
                          { id: 'STANDARD', label: 'Standard', desc: 'Balanced detail' },
                          { id: 'DEEP', label: 'Deep', desc: 'Comprehensive detail' },
                          { id: 'EXPERT', label: 'Expert', desc: 'Technical, no guardrails' },
                        ].map((level) => (
                          <button
                            key={level.id}
                            onClick={() => setFormData(prev => ({ ...prev, complexity: level.id as any }))}
                            className={cn(
                              'p-4 rounded-xl border-2 transition-all text-center',
                              formData.complexity === level.id
                                ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                                : 'border-border hover:border-primary/50 hover:bg-accent/50'
                            )}
                          >
                            <p className="font-medium">{level.label}</p>
                            <p className="text-xs text-muted-foreground mt-1">{level.desc}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.notifications}
                          onChange={(e) => setFormData(prev => ({ ...prev, notifications: e.target.checked }))}
                          className="w-5 h-5 rounded border-border text-primary focus:ring-2 focus:ring-ring"
                        />
                        <span className="text-sm">Enable smart notifications (study reminders, battle invites, streak alerts)</span>
                      </label>
                    </div>
                  </div>
                )}

                {currentStep === 5 && (
                  <div className="text-center">
                    <div className="w-24 h-24 mx-auto mb-6 rounded-2xl bg-green-100 flex items-center justify-center">
                      <Check className="h-12 w-12 text-green-600" />
                    </div>
                    <h2 className="text-2xl font-bold mb-4">You're All Set!</h2>
                    <p className="text-muted-foreground mb-8 max-w-md mx-auto">
                      Your personalized Future OS workspace is ready.
                      Based on your preferences, we've configured your chat canvas,
                      learning paths, and workspace settings.
                    </p>
                    <div className="bg-muted/50 rounded-xl p-6 text-left max-w-md mx-auto">
                      <h4 className="font-medium mb-4">Your Configuration:</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Persona</span>
                          <span className="font-medium capitalize">{formData.persona.toLowerCase()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Goals</span>
                          <span className="font-medium">{formData.goals.length} selected</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Interests</span>
                          <span className="font-medium">{formData.interests.length} topics</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Language</span>
                          <span className="font-medium capitalize">{formData.language}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Complexity</span>
                          <span className="font-medium capitalize">{formData.complexity.toLowerCase()}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Navigation buttons */}
                <div className="flex justify-between pt-6 border-t border-border">
                  <button
                    onClick={handleBack}
                    disabled={currentStep === 0}
                    className={cn(
                      'px-6 py-3 rounded-xl font-medium transition-colors',
                      currentStep === 0
                        ? 'text-muted-foreground cursor-not-allowed'
                        : 'text-muted-foreground hover:text-foreground bg-accent'
                    )}
                  >
                    <ArrowLeft className="h-5 w-5 mr-2" />
                    Back
                  </button>
                  <button
                    onClick={currentStep === steps.length - 1 ? handleSubmit : handleNext}
                    disabled={isSubmitting || (currentStep === 1 && !formData.persona) || (currentStep === 2 && formData.goals.length === 0)}
                    className={cn(
                      'px-8 py-3 rounded-xl font-semibold transition-colors',
                      isSubmitting || (currentStep === 1 && !formData.persona) || (currentStep === 2 && formData.goals.length === 0)
                        ? 'bg-muted text-muted-foreground cursor-not-allowed'
                        : 'bg-primary text-primary-foreground hover:bg-primary/90'
                    )}
                  >
                    {isSubmitting ? (
                      'Setting up...'
                    ) : currentStep === steps.length - 1 ? (
                      'Launch Future OS'
                    ) : (
                      <>
                        Next
                        <ArrowRight className="h-5 w-5 ml-2" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}