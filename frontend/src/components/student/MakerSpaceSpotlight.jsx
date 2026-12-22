import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

const MakerSpaceSpotlight = () => (
    <section className="mb-5">
        <div className="mb-3 flex items-center gap-2">
            <span className="h-4 w-1 rounded-full bg-[#14B8A6]" />
            <h2 className="text-[15px] font-bold text-[#1E293B]">Spotlight</h2>
        </div>
        <Link
            to="/student/maker-space"
            className="relative flex min-h-[142px] overflow-hidden rounded-[22px] bg-[#0D806F] text-white shadow-sm transition hover:brightness-105 active:opacity-90"
        >
            <div className="relative z-10 flex w-[72%] flex-col items-start justify-center px-4 py-4 sm:px-5">
                <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#C4FFF3]">✦ Maker Space</p>
                <h3 className="mt-0.5 text-[17px] font-extrabold leading-tight tracking-tight sm:text-lg">Build anything</h3>
                <p className="mt-1 max-w-[245px] text-[10px] leading-[1.4] text-white/90 sm:text-[11px]">
                    3D printers, laser cutter, IoT kits and mentors. Open to all students.
                </p>
                <span className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[10px] font-bold text-[#0D806F]">
                    Explore <ArrowRight size={12} />
                </span>
            </div>
            <div className="absolute -right-8 top-1/2 h-[128%] w-[52%] -translate-y-1/2 overflow-hidden rounded-l-full bg-[#0B1E36]">
                <img
                    src="/images/maker-space-workshop.svg"
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover object-center"
                />
            </div>
        </Link>
    </section>
);

export default MakerSpaceSpotlight;
