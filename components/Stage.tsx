'use client';
import dynamic from 'next/dynamic';
// the film needs the browser (WebGL, fonts, pointer), so it is never rendered on the server
const Film = dynamic(() => import('./Film'), { ssr: false, loading: () => <div className="loader"><div className="card"><span className="kana">アイザック・アルメイダ</span></div></div> });
export default function Stage() { return <Film />; }
