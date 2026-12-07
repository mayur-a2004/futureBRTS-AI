import { Button } from "@/components/ui/Button"
import { Hammer, Heart, Zap, Globe, ShieldCheck, Cpu, Terminal, Fingerprint, ChevronDown, Send, Sparkles, CheckCircle2 } from "lucide-react"
import { motion, AnimatePresence, useScroll, useTransform } from "framer-motion"
import { useState } from "react"

export default function Careers() {
    const { scrollYProgress } = useScroll();
    const opacityHero = useTransform(scrollYProgress, [0, 0.2], [1, 0]);

    // Open positions are listed only when the company has really opened them; there is no list now.
    const jobsData: any[] = [];

    return (
        <div className="pt-24 pb-16 px-6 max-w-7xl mx-auto text-center text-white space-y-16 md:space-y-20 font-sans overflow-x-hidden relative">

            {/* --- SECTION 1: THE MISSION CALL --- */}
            <section className="relative space-y-12">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{ opacity: opacityHero }}
                    className="relative"
                >
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-purple-500/5 blur-[120px] -z-10" />
                    <div className="space-y-6">
                        <div className="inline-flex items-center gap-2.5 px-6 py-2 rounded-full bg-indigo-500/5 border border-indigo-500/10 text-[10px] font-black uppercase tracking-[0.6em] text-indigo-400 backdrop-blur-md">
                            <Fingerprint size={12} className="animate-pulse text-indigo-500" /> BIOMETRIC_RECRUIT_ACTIVE
                        </div>
                        <h1 className="text-3xl md:text-5xl font-black leading-none tracking-tighter uppercase italic">
                            JOIN THE <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-indigo-400 to-purple-400 animate-gradient-x drop-shadow-[0_0_20px_rgba(168,85,247,0.3)]">ARCHITECTS.</span>
                        </h1>
                    </div>
                </motion.div>

                <p className="text-base md:text-lg text-gray-500 font-medium leading-relaxed max-w-5xl mx-auto border-y border-white/5 py-8 italic px-6">
                    "We are not looking for passive employees. We are recruiting rogue engineers and elite minds to build the core infrastructure of human advancement. Are you ready for <span className="text-white font-black italic">operational excellence?</span>"
                </p>
            </section>

            {/* --- SECTION 2: THE 3-PROTOCOL VALUES --- */}
            <section className="grid md:grid-cols-3 gap-6 text-left">
                <RoboCultureCard
                    icon={<Hammer />}
                    title="SYSTEM_INTEGRITY"
                    label="VAL_01"
                    desc="We respect the code. We build deterministic, high-uptime architectures that don't fail under load. Quality is a prerequisite."
                    color="indigo"
                />
                <RoboCultureCard
                    icon={<Zap />}
                    title="ABSOLUTE_VELOCITY"
                    label="VAL_02"
                    desc="We iterate in hours, not weeks. Our cycle-time is a competitive weapon. We move as fast as the intelligence we're building."
                    color="purple"
                    active
                />
                <RoboCultureCard
                    icon={<Heart />}
                    title="RADICAL_HONESTY"
                    label="VAL_03"
                    desc="Direct feedback loops are essential for survival. We skip the office politics and focus on solving the objective."
                    color="pink"
                />
            </section>

            {/* --- SECTION 3: THE ENVIRONMENT HUD (Stats & Culture) --- */}
            <section className="bg-[#020204]/90 border border-white/5 rounded-[3rem] p-8 md:p-12 relative overflow-hidden group shadow-[inset_0_0_30px_rgba(168,85,247,0.02)]">
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-purple-600/5 blur-[120px] -z-10 group-hover:opacity-100 transition-opacity duration-1000" />

                <div className="grid lg:grid-cols-2 gap-12 items-center relative z-10">
                    <div className="text-left space-y-8">
                        <div className="space-y-4">
                            <h2 className="text-2xl md:text-3xl font-black tracking-tighter italic uppercase text-white leading-none">WORK_SPECS.</h2>
                            <div className="h-1 w-20 bg-purple-500" />
                            <p className="text-sm md:text-base text-gray-500 font-medium leading-relaxed">
                                Our operational environment is optimized for high-performance output. We provide the tools; you provide the brilliance.
                            </p>
                        </div>

                        <div className="grid gap-4">
                            <EnvSpec title="GLOBAL_REMOTE_SYNC" desc="Work from any sector on the planet. Fully asynchronous protocols enabled." />
                            <EnvSpec title="EQUITY_GENESIS" desc="Ownership stake for every core builder. We win as one collective unit." />
                            <EnvSpec title="NEURAL_UPGRADE_FIX" desc="Unlimited learning budget. We fund your specialized certifications." />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 relative">
                        <RoboFeature icon={<Globe />} label="Global_Sync" active />
                        <RoboFeature icon={<Terminal />} label="Async_Ops" />
                        <RoboFeature icon={<Cpu />} label="AI_First" />
                        <RoboFeature icon={<ShieldCheck />} label="Secured" active />
                    </div>
                </div>
            </section>

            {/* --- SECTION 4: THE OPEN PORTS (Job Board) --- */}
            <div className="text-left space-y-12 max-w-6xl mx-auto">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b border-white/5 pb-8">
                    <div className="space-y-3">
                        <h2 className="text-2xl md:text-3xl font-black tracking-tighter uppercase italic text-white leading-none">OPEN_PORTS.</h2>
                        <p className="text-gray-600 font-black uppercase tracking-[0.4em] text-[9px] pl-2 border-l border-purple-500 font-mono">Available units for neural integration</p>
                    </div>
                    <div className="flex gap-4">
                        <div className="px-5 py-2 bg-purple-500/10 border border-purple-500/20 rounded-full text-[9px] font-black uppercase tracking-[0.2em] text-purple-400 font-mono">ACTIVE_SLOTS: {String(jobsData.length).padStart(2, '0')}</div>
                    </div>
                </div>

                <div className="grid gap-6">
                    <p data-testid="careers-no-openings" className="text-sm text-gray-500">No open positions are listed right now.</p>
                </div>
            </div>

            {/* --- SECTION 5: THE UNKNOWN ENTITY --- */}
            <div className="bg-[#020204]/90 border border-white/5 rounded-[3rem] p-8 md:p-12 text-center space-y-6 relative overflow-hidden group">
                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-purple-500/5 to-transparent -z-10" />
                <h3 className="text-2xl md:text-4xl font-black italic tracking-tighter uppercase leading-none text-white">PORTAL_NOT_ACTIVE?</h3>
                <p className="text-sm md:text-base text-gray-500 max-w-2xl mx-auto font-medium leading-relaxed italic border-x border-white/5 px-6">
                    "Extraordinary talent is hard to categorize. If you are the outlier we need, transmit your raw data to our core directly."
                </p>
                <div className="pt-4">
                    <Button className="px-12 py-5 bg-white text-black font-black uppercase tracking-[0.3em] text-[10px] rounded-2xl hover:bg-purple-600 hover:text-white transition-all shadow-xl border-none">
                        TRANSMIT_DATA_SET
                    </Button>
                </div>
                <div className="flex justify-center gap-8 text-[9px] font-black uppercase tracking-[0.5em] text-gray-800 pt-4 font-mono">
                    <div>REPLY_LATENCY: {'<'} 24H</div>
                    <div>PRIORITY: CRITICAL</div>
                </div>
            </div>
        </div>
    )
}

function RoboCultureCard({ icon, title, desc, label, color, active }: any) {
    const colorMap: any = {
        indigo: "text-indigo-400 border-indigo-500/20 group-hover:bg-indigo-600",
        purple: "text-purple-400 border-purple-500/20 group-hover:bg-purple-600",
        pink: "text-pink-400 border-pink-500/20 group-hover:bg-pink-600",
    }
    return (
        <div className={`p-8 rounded-[2.5rem] bg-[#050508] border border-white/5 transition-all duration-700 group h-full relative overflow-hidden flex flex-col items-start ${active ? 'shadow-[0_30px_60px_rgba(168,85,247,0.06)] border-purple-500/30' : 'hover:bg-white/[0.02]'}`}>
            <span className="absolute top-8 right-8 text-[9px] font-black font-mono text-gray-800">{label}</span>
            <div className={`w-14 h-14 rounded-xl bg-white/[0.02] border border-white/5 flex items-center justify-center mb-8 transition-all duration-500 group-hover:text-white group-hover:scale-105 ${colorMap[color]}`}>
                {icon}
            </div>
            <div className="space-y-4 flex-1">
                <h3 className="text-xl md:text-2xl font-black italic tracking-tighter uppercase group-hover:text-white transition-colors">{title}</h3>
                <p className="text-xs md:text-sm font-medium leading-relaxed text-gray-500 group-hover:text-gray-400 transition-colors">
                    {desc}
                </p>
            </div>
            <div className="pt-8 w-full opacity-10 group-hover:opacity-100 transition-opacity">
                <div className="h-px w-full bg-white/5 relative overflow-hidden">
                    <div className={`h-full bg-current w-0 group-hover:w-full transition-all duration-[1200ms] ${colorMap[color] && colorMap[color].replace('text-', 'bg-')}`} />
                </div>
            </div>
        </div>
    )
}

function EnvSpec({ title, desc }: any) {
    return (
        <div className="space-y-1.5 group cursor-default">
            <div className="flex items-center gap-3">
                <div className="w-1.5 h-1.5 rounded-full bg-purple-500 group-hover:scale-150 transition-transform shadow-[0_0_10px_rgba(168,85,247,1)]" />
                <h4 className="text-lg font-black italic uppercase text-white tracking-tighter">{title}</h4>
            </div>
            <p className="text-gray-600 font-medium text-xs md:text-sm pl-4 text-left group-hover:text-gray-400 transition-colors">{desc}</p>
        </div>
    )
}

function RoboFeature({ icon, label, active }: any) {
    return (
        <div className={`p-8 aspect-square rounded-[2rem] border flex flex-col items-center justify-center text-center space-y-3 transition-all duration-700 hover:scale-[1.03] group ${active ? 'bg-purple-600 border-purple-500 text-white shadow-xl' : 'bg-[#050508] border-white/5 text-gray-700 hover:border-white/10'}`}>
            <div className="group-hover:rotate-6 transition-transform">{icon}</div>
            <span className="text-[9px] font-black uppercase tracking-widest font-mono">{label}</span>
        </div>
    )
}

