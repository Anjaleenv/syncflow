"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Download,
  MonitorUp,
  Users,
  Check,
  Circle,
  LayoutDashboard,
  MessageSquare,
  Mic,
  MousePointer2,
  Plus,
  Square,
  StickyNote,
  Video,
} from "lucide-react";
import { api, ApiError, workspaceUrl, type Workspace } from "@/lib/api";
import AccountMenu from "./AccountMenu";
import ThemeToggle from "./ThemeToggle";
import styles from "./LandingPage.module.css";

function WorkspacePreview() {
  return (
    <div
      className={styles.preview}
      aria-label="Illustration of a SyncFlow planning board with notes and a video call"
    >
      <div className={styles.previewHeader}>
        <span>
          <span className={styles.miniLogo}>
            <LayoutDashboard size={14} />
          </span>{" "}
          Product planning
        </span>
        <span className={styles.previewLabel}>Example workspace</span>
      </div>
      <div className={styles.previewCanvas}>
        <div className={styles.previewTools}>
          <MousePointer2 size={17} />
          <StickyNote size={17} />
          <Square size={17} />
          <Circle size={17} />
          <Plus size={17} />
        </div>
        <div className={styles.boardHeading}>
          A little space for
          <br />
          <strong>your next big idea.</strong>
        </div>
        <div className={styles.previewConnector} aria-hidden="true" />
        <div className={`${styles.note} ${styles.noteYellow}`}>
          <span>THE IDEA</span>
          <p>Make collaboration feel simple.</p>
        </div>
        <div className={`${styles.note} ${styles.noteMint}`}>
          <span>THE PLAN</span>
          <p>
            <Check size={14} /> Bring the team together
          </p>
          <p>
            <Check size={14} /> Connect the dots
          </p>
          <p>
            <span className={styles.emptyCheck} /> Build something great
          </p>
        </div>
        <div className={styles.cursor}>
          <MousePointer2 size={23} fill="currentColor" />
          <span>Alex</span>
        </div>
        <div className={styles.ideaChip}>
          <MessageSquare size={15} /> “Let’s try this together.”
        </div>
        <div className={styles.previewCall}>
          <div className={styles.callAvatar}>A</div>
          <div>
            <strong>Ideas flow better together</strong>
            <span>Video, voice, and a shared canvas</span>
          </div>
          <Mic size={16} />
          <Video size={17} />
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const router = useRouter();
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");

  function joinMeeting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = invite.trim();
    let roomId = value;
    if (value.includes("/") || value.includes("://")) {
      try {
        const url = new URL(value, window.location.origin);
        const match = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]+)\/?$/);
        roomId = match?.[1] || "";
      } catch {
        roomId = "";
      }
    }
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(roomId)) {
      setError(
        "Enter a meeting link or a room ID using letters, numbers, hyphens, or underscores.",
      );
      return;
    }
    router.push(`/room/${encodeURIComponent(roomId)}`);
  }

  async function startMeeting() {
    try { const workspace = await api<Workspace>('workspaces', 'POST', { kind: 'meeting', title: 'Instant meeting' }); router.push(workspaceUrl(workspace)); }
    catch (e) { if (e instanceof ApiError && e.status === 401) router.push('/login'); else setError((e as Error).message); }
  }

  return (
    <main className={styles.page}>
      <a className={styles.skipLink} href="#get-started">
        Skip to workspace options
      </a>
      <div className={styles.shell}>
        <header className={styles.header}>
          <Link href="/" className={styles.brand} aria-label="SyncFlow home">
            <span className={styles.logo}>
              <LayoutDashboard size={21} strokeWidth={2} />
            </span>
            SyncFlow<span className={styles.brandDot}>.</span>
          </Link>
          <nav aria-label="Main navigation" className={styles.nav}>
            <Link href="/dashboard">Whiteboard</Link>
            <Link href="/meetings">Meetings</Link>
            <AccountMenu />
            <ThemeToggle />
            <Link className={styles.navCta} href="/signup">
              Get started
            </Link>
          </nav>
        </header>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              A shared space for your next big thing
            </p>
            <h1 id="hero-title">
              Good ideas.
              <br />
              Great company.
              <br />
              <span>One shared space.</span>
            </h1>
            <p className={styles.intro}>
              Turn a conversation into a plan. Sketch together, meet face to
              face, and keep every idea connected with SyncFlow.
            </p>
            <div className={styles.heroActions}>
              <Link className={styles.primaryButton} href="/dashboard">
                <LayoutDashboard size={18} />
                Open whiteboard
              </Link>
              <button className={styles.secondaryButton} onClick={startMeeting}>
                <Video size={18} />
                Start a meeting
              </button>
            </div>
            <p className={styles.heroHint}>
              Pick a space. Share the link. Make something happen.
            </p>
          </div>
          <div className={styles.heroVisual}>
            <div className={styles.visualGlow} />
            <WorkspacePreview />
            <div className={styles.previewCaption}>
              <span className={styles.captionLine} />
              Less switching tabs. More moving ideas forward.
            </div>
          </div>
        </section>
        <section
          className={styles.orbitSection}
          aria-labelledby="together-title"
        >
          <div className={styles.orbitHeading}>
            <p className={styles.eyebrow}>A little more connected</p>
            <h2 id="together-title">
              All your ideas.
              <br />
              <span>All your people.</span>
              <br />
              One happy place.
            </h2>
            <p>From the first sketch to the next conversation.</p>
          </div>
          <Link
            href="/dashboard"
            className={`${styles.orbitBubble} ${styles.orbitBoard}`}
            aria-label="Explore the whiteboard"
            title="Whiteboard"
          >
            <LayoutDashboard />
          </Link>
          <Link
            href="/meetings"
            className={`${styles.orbitBubble} ${styles.orbitVideo}`}
            aria-label="Explore video meetings"
            title="Video meetings"
          >
            <Video />
          </Link>
          <Link
            href="/meetings?schedule=1"
            className={`${styles.orbitBubble} ${styles.orbitCalendar}`}
            aria-label="Open the meeting scheduler"
            title="Schedule a meeting"
          >
            <CalendarDays />
          </Link>
          <Link
            href="/dashboard"
            className={`${styles.orbitBubble} ${styles.orbitNote}`}
            aria-label="Create sticky notes on a board"
            title="Sticky notes"
          >
            <StickyNote />
          </Link>
          <Link
            href="/meetings"
            className={`${styles.orbitBubble} ${styles.orbitChat}`}
            aria-label="Find a meeting to chat with your team"
            title="Meeting chat"
          >
            <MessageSquare />
          </Link>
          <Link
            href="/meetings"
            className={`${styles.orbitBubble} ${styles.orbitScreen}`}
            aria-label="Explore screen sharing in meetings"
            title="Screen sharing"
          >
            <MonitorUp />
          </Link>
          <Link
            href="/dashboard"
            className={`${styles.orbitBubble} ${styles.orbitExport}`}
            aria-label="Open a board to export your ideas"
            title="Board export"
          >
            <Download />
          </Link>
          <Link
            href="/meetings"
            className={`${styles.orbitBubble} ${styles.orbitTeam}`}
            aria-label="Meet with your team"
            title="Team meetings"
          >
            <Users />
          </Link>
        </section>
        <section
          className={styles.startSection}
          id="get-started"
          aria-labelledby="start-title"
        >
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>Your space, your way</p>
              <h2 id="start-title">What are we working on?</h2>
            </div>
            <p>
              Jump into a canvas, gather your team,
              <br className={styles.desktopBreak} /> or make time for the next
              conversation.
            </p>
          </div>
          <div className={styles.destinations}>
            <Link
              className={`${styles.destination} ${styles.boardCard}`}
              href="/dashboard"
            >
              <span className={styles.cardIcon}>
                <LayoutDashboard size={25} />
              </span>
              <h3>Give your ideas room.</h3>
              <p>
                Notes, shapes, and connections on a shared canvas. See your
                team’s changes as they happen.
              </p>
              <span className={styles.cardAction}>Open whiteboard</span>
              <div className={styles.cardSketch} aria-hidden="true">
                <span>What if…</span>
                <i />
                <span>Let’s try it.</span>
              </div>
            </Link>
            <Link className={styles.destination} href="/meetings">
              <span className={styles.cardIcon}>
                <Video size={25} />
              </span>
              <h3>Bring everyone together.</h3>
              <p>
                Find your meetings, share an invite, and collaborate with video,
                screen sharing, and chat.
              </p>
              <span className={styles.cardAction}>Explore meetings</span>
            </Link>
            <Link className={styles.destination} href="/meetings?schedule=1">
              <span className={styles.cardIcon}>
                <CalendarDays size={25} />
              </span>
              <h3>Make a little time.</h3>
              <p>
                Plan your next session, save a meeting link, and add it to your
                Google Calendar.
              </p>
              <span className={styles.cardAction}>Schedule a meeting</span>
            </Link>
          </div>
        </section>
        <section className={styles.joinSection} aria-labelledby="join-title">
          <div>
            <span className={styles.joinIcon}>
              <Video size={21} />
            </span>
            <h2 id="join-title">Already have an invite?</h2>
            <p>Your team is just a link away.</p>
          </div>
          <form className={styles.joinForm} onSubmit={joinMeeting}>
            <label className={styles.srOnly} htmlFor="meeting-invite">
              Meeting link or room ID
            </label>
            <div className={styles.joinInputRow}>
              <input
                id="meeting-invite"
                value={invite}
                onChange={(event) => {
                  setInvite(event.target.value);
                  setError("");
                }}
                required
                placeholder="Paste a meeting link or room ID"
                aria-describedby={error ? "invite-error" : undefined}
                aria-invalid={!!error}
              />
              <button type="submit">Join meeting</button>
            </div>
            {error && (
              <p id="invite-error" role="alert" className={styles.error}>
                {error}
              </p>
            )}
          </form>
        </section>
        <section className={styles.faqSection} aria-labelledby="faq-title">
          <div className={styles.faqIntro}>
            <p className={styles.eyebrow}>Good to know</p>
            <h2 id="faq-title">
              A few questions,
              <br />
              <span>before you flow.</span>
            </h2>
            <p>
              Everything you need to find your feet and bring your team along.
            </p>
          </div>
          <div className={styles.faqList}>
            <details open>
              <summary>
                <Plus size={19} />
                How do I get started?
              </summary>
              <p>
                Open the whiteboard to sketch an idea, or start a meeting to
                bring people together. If someone has invited you, paste their
                link into the join form above.
              </p>
            </details>
            <details>
              <summary>
                <Plus size={19} />
                Can we work on the same whiteboard?
              </summary>
              <p>
                Yes. Share the same board link with your team to collaborate on
                notes, shapes, and connections. Each meeting has its own
                whiteboard.
              </p>
            </details>
            <details>
              <summary>
                <Plus size={19} />
                Do I need to turn my camera on?
              </summary>
              <p>
                You choose. Check your camera and microphone in the lobby before
                joining. You can also join with your camera off and use meeting
                chat.
              </p>
            </details>
            <details>
              <summary>
                <Plus size={19} />
                Can I take my ideas with me?
              </summary>
              <p>
                Use the whiteboard toolbar to download a PNG image or export the
                board as JSON. You can also add scheduled meetings to Google
                Calendar.
              </p>
            </details>
          </div>
        </section>
        <footer className={styles.footer}>
          <Link href="/" className={styles.footerBrand}>
            SyncFlow.
          </Link>
          <p>A little more connected. A lot more possible.</p>
          <div>
            <Link href="/dashboard">Whiteboard</Link>
            <Link href="/meetings">Meetings</Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
