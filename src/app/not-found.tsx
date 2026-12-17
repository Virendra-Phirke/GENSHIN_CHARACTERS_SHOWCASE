import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <main className="profile-page min-h-screen bg-[#0b0f16] text-[#e6e8ed] flex items-center justify-center p-6 text-center">
      <div className="max-w-md w-full p-8 rounded-2xl border border-white/10 bg-[#121824]/95">
        <span className="text-[10px] font-bold tracking-[0.2em] text-[#c8a96e] block mb-2">
          404 · PAGE NOT FOUND
        </span>
        <h1 className="text-2xl font-semibold mb-2 text-[#f3f5f9]">
          Showcase Route Not Found
        </h1>
        <p className="text-xs text-[#929baa] mb-6 leading-relaxed">
          The requested showcase URL does not exist or may be from an outdated link.
        </p>
        <Link href="/" className="primary-button inline-flex items-center gap-2">
          <ArrowLeft size={14} /> Return to Showcase
        </Link>
      </div>
    </main>
  );
}
