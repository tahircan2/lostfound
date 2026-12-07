import LiquidGlass from "liquid-glass-react";
import { Button } from "@astryxdesign/core/Button";
import { SparklesIcon, MagnifyingGlassIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import { signIn } from "./auth";
import Logo from "./Logo";

const FEATURES = [
  { icon: SparklesIcon, title: "Tagged automatically", text: "Every photo is described by Azure AI Vision." },
  { icon: MagnifyingGlassIcon, title: "Search by what it is", text: "Type “umbrella” and see every match." },
  { icon: ShieldCheckIcon, title: "Campus accounts only", text: "Sign in with your Microsoft account." },
];

export default function Landing() {
  return (
    <main className="landing">
      <LiquidGlass
        style={{ position: "fixed", top: "50%", left: "50%" }}
        cornerRadius={32} padding="0" displacementScale={40} blurAmount={0.06} elasticity={0.08} saturation={150}
      >
        <div className="hero">
          <div className="brand"><Logo size={36} /><span>Lost &amp; Found</span></div>
          <h1>Lost something on campus?<br /><span className="grad">Someone may have found it.</span></h1>
          <p className="lead">A shared board for lost and found items. Post a photo, and it becomes searchable in seconds.</p>
          <Button variant="primary" size="lg" label="Continue with Microsoft" onClick={signIn} />
          <ul className="features">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <span className="feat-icon"><Icon /></span>
                <div><strong>{title}</strong><span>{text}</span></div>
              </li>
            ))}
          </ul>
        </div>
      </LiquidGlass>
    </main>
  );
}
