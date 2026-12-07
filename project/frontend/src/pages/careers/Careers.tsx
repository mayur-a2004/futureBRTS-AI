import { Briefcase } from "lucide-react"
import { Link } from "react-router-dom"

// Career Explorer. No job-listing source is connected, so no jobs are shown. (The page used to list
// invented jobs with salaries and "% match" under a DEMO MODE badge, and its buttons did nothing.)
export default function Careers() {
    return (
        <div className="text-white space-y-6 pb-20">
            <div className="relative p-10 bg-[#0A0A0A] border border-white/5 rounded-[40px] overflow-hidden">
                <div className="flex items-center gap-4">
                    <Briefcase size={36} className="text-indigo-400" />
                    <h1 className="text-3xl font-black tracking-tight">Career Explorer</h1>
                </div>
            </div>
            <div data-testid="careers-not-connected" className="p-8 bg-white/[0.02] border border-white/10 rounded-3xl space-y-3 text-sm text-gray-300">
                <p>No job-listing source is connected yet, so no jobs are shown here.</p>
                <p className="text-gray-500">
                    You can plan the skills for a role in <Link to="/roadmap" className="text-indigo-300 underline">Study roadmaps</Link> or find
                    companies near you in <Link to="/leads" className="text-indigo-300 underline">Lead Finder</Link> (OpenStreetMap data).
                </p>
            </div>
        </div>
    )
}
