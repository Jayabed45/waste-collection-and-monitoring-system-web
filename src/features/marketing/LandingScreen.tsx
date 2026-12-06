"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import PublicCollectionMap from "./PublicCollectionMap";

export default function Home() {
  const [flow, setFlow] = useState({ step: 0, returning: false });
  const { step: activeStep, returning } = flow;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFlow((current) => {
        if (current.step !== activeStep || current.returning !== returning) return current;
        if (!returning && activeStep === 4) return { step: 4, returning: true };
        if (returning && activeStep === 0) return { step: 0, returning: false };
        return { step: activeStep + (returning ? -1 : 1), returning };
      });
    }, !returning && activeStep === 4 ? 600 : returning && activeStep === 0 ? 800 : returning ? 570 : 2400);
    return () => window.clearTimeout(timer);
  }, [activeStep, returning]);

  const advanceOnArrival = (step: number) => () => setFlow((current) =>
    current.step === step && current.returning === returning
      ? { step: step + (returning ? -1 : 1), returning }
      : current
  );
  const connectorDot = (leg: number) => {
    const fromStep = returning ? leg + 1 : leg;
    return activeStep === fromStep
      ? <span className={returning ? "workflow-dot-return" : undefined} onAnimationEnd={advanceOnArrival(fromStep)} />
      : null;
  };

  return (
    <main className="landing-page">
      <header className="landing-header">
        <Link className="landing-wordmark" href="/" aria-label="Waste Collection home">
          <Image className="landing-logo" src="/Img/2.png" alt="" aria-hidden="true" width={30} height={30} />
          <span><strong>Waste Collection</strong><small>Monitoring System</small></span>
        </Link>
      </header>

      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-copy">
          <div className="landing-eyebrow"><span /> COMMUNITY OPERATIONS</div>
          <h1 id="landing-title">A cleaner community starts with <em>better coordination.</em></h1>
          <p className="hero-description">Plan collection schedules, coordinate service routes, and keep daily operations on track from one place.</p>
          <a className="primary-button hero-button" href="https://expo.dev/artifacts/eas/p-_cIEAGmPYaq7pEeodMrYCWRBIFFgMCef9YdB6-a_o.apk" download="waste-collection-android-v1.0.0.apk">
            Download Android app <span aria-hidden="true">↓</span>
          </a>
          <p className="hero-download-meta">Android APK · Version 1.0.0 (7)</p>
        </div>
        <div className="landing-visual">
          <Image className="landing-mascot" src="/Img/1.png" alt="A cheerful panda recycling mascot holding up a phone with recycling symbols." fill sizes="(max-width: 720px) 80vw, 440px" priority />
        </div>
        <a className="landing-scroll-cue" href="#community-services" aria-label="Scroll down to learn how community collection works">
          <span className="landing-scroll-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 7 7 7-7M5 11l7 7 7-7" /></svg></span>
        </a>
      </section>

      <section className="landing-services" id="community-services" aria-labelledby="services-title">
        <div className="landing-services-inner">
          <div className="landing-eyebrow"><span /> THE RESIDENT JOURNEY</div>
          <div className="landing-services-heading"><h2 id="services-title">Your pickup, from sign-up to history.</h2><p>See how a resident account connects your home to each collection update.</p></div>
          <div className="workflow-canvas" role="group" aria-label="Resident journey from account request to pickup history">
            <div className="workflow-canvas-bar"><span>RESIDENT JOURNEY</span><span><i /> 5 linked steps</span></div>
            <article className={`workflow-node workflow-node-request${activeStep === 0 ? " is-active" : ""}`}>
              <div className="workflow-node-top"><span className="workflow-node-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M3.5 20v-1.5A4.5 4.5 0 0 1 8 14h2a4.5 4.5 0 0 1 4.5 4.5V20M18 8v6M15 11h6" /></svg></span><span className="workflow-node-step">STEP 01</span></div>
              <h3>Request an account</h3><p>Sign up with your name and email. An administrator reviews access.</p>
              <span className="workflow-node-port output-port" aria-hidden="true" />
            </article>
            <div className="workflow-connector connector-one" aria-hidden="true">{connectorDot(0)}</div>
            <article className={`workflow-node workflow-node-home${activeStep === 1 ? " is-active" : ""}`}>
              <span className="workflow-node-port input-port" aria-hidden="true" />
              <div className="workflow-node-top"><span className="workflow-node-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7" /><path d="M18 4v4M16 6h4" /></svg></span><span className="workflow-node-step">STEP 02</span></div>
              <h3>Pin your home</h3><p>Choose your barangay, enter your address, and place a pickup pin on the map.</p>
              <span className="workflow-node-port output-port" aria-hidden="true" />
            </article>
            <div className="workflow-connector connector-two" aria-hidden="true">{connectorDot(1)}</div>
            <article className={`workflow-node workflow-node-schedule${activeStep === 2 ? " is-active" : ""}`}>
              <span className="workflow-node-port input-port" aria-hidden="true" />
              <div className="workflow-node-top"><span className="workflow-node-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="16" rx="1" /><path d="M8 3v4M16 3v4M4 10h16M8 14h3M8 17h6" /></svg></span><span className="workflow-node-step">STEP 03</span></div>
              <h3>Get your schedule</h3><p>See upcoming collection dates assigned to your service area.</p>
              <span className="workflow-node-port output-port" aria-hidden="true" />
            </article>
            <div className="workflow-connector connector-three" aria-hidden="true">{connectorDot(2)}</div>
            <article className={`workflow-node workflow-node-tracking${activeStep === 3 ? " is-active" : ""}`}>
              <span className="workflow-node-port input-port" aria-hidden="true" />
              <div className="workflow-node-top"><span className="workflow-node-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h12v11H3zM15 11h4l3 3v4h-7z" /><circle cx="7" cy="19" r="2" /><circle cx="18" cy="19" r="2" /><path d="M7 4v-2M5 4h4" /></svg></span><span className="workflow-node-step">STEP 04</span></div>
              <h3>Follow the truck</h3><p>When a trip is active, see its location, route progress, and estimated arrival.</p>
              <span className="workflow-node-port output-port" aria-hidden="true" />
            </article>
            <div className="workflow-connector connector-four" aria-hidden="true">{connectorDot(3)}</div>
            <article className={`workflow-node workflow-node-history${activeStep === 4 ? " is-active" : ""}`}>
              <span className="workflow-node-port input-port" aria-hidden="true" />
              <div className="workflow-node-top"><span className="workflow-node-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5M4 19h17M7 15l4-4 3 2 5-6" /><circle cx="19" cy="7" r="1" /></svg></span><span className="workflow-node-step">STEP 05</span></div>
              <h3>Review each pickup</h3><p>Get collection updates and revisit your household pickup history.</p>
            </article>
          </div>
        </div>
      </section>

      <PublicCollectionMap />

    </main>
  );
}
