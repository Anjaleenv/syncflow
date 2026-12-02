"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ArrowLeft,
  ArrowUpRight,
  Camera,
  Check,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  Eye,
  EyeOff,
  Fingerprint,
  ImagePlus,
  KeyRound,
  LoaderCircle,
  Mail,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  UserRound,
} from "lucide-react";
import AccountShell from "@/components/AccountShell";
import { useAccount } from "@/hooks/useAccount";
import { api, ApiError, type Account } from "@/lib/api";
import { prepareAvatar } from "@/lib/avatar";
import styles from "./settings.module.css";

type Feedback = { kind: "success" | "error"; text: string } | null;
const errorMessage = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : "Connection failed. Please try again.";

function Notice({ feedback, id }: { feedback: Feedback; id?: string }) {
  if (!feedback) return null;
  const Icon = feedback.kind === "success" ? CheckCheck : CircleAlert;
  return (
    <div
      id={id}
      className={`${styles.notice} ${feedback.kind === "error" ? styles.noticeError : styles.noticeSuccess}`}
      role={feedback.kind === "error" ? "alert" : "status"}
    >
      <Icon size={17} aria-hidden="true" />
      <span>{feedback.text}</span>
    </div>
  );
}

function Avatar({
  name,
  src,
  large = false,
}: {
  name: string;
  src: string;
  large?: boolean;
}) {
  return (
    <div className={`${styles.avatar} ${large ? styles.avatarLarge : ""}`}>
      {src ? (
        // Avatars are local raster data URLs that have already been resized.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={`${name}'s profile photo`}
          width={large ? 88 : 44}
          height={large ? 88 : 44}
        />
      ) : (
        <span aria-label="Profile initials">
          {name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0])
            .join("")
            .toUpperCase() || "S"}
        </span>
      )}
    </div>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  disabled,
  autoComplete,
  minLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  autoComplete: string;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label className={styles.label} htmlFor={id}>
      {label}
      <span className={styles.passwordInput}>
        <input
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required
          minLength={minLength}
          maxLength={128}
          autoComplete={autoComplete}
          disabled={disabled}
        />
        <button
          type="button"
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
          disabled={disabled}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  );
}

function SettingsContent({
  account,
  updateAccount,
  refresh,
}: {
  account: Account;
  updateAccount: (account: Account) => void;
  refresh: () => Promise<Account>;
}) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [name, setName] = useState(account.name);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [profileFeedback, setProfileFeedback] = useState<Feedback>(null);
  const [emailFeedback, setEmailFeedback] = useState<Feedback>(null);
  const [passwordFeedback, setPasswordFeedback] = useState<Feedback>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);
  const [refreshBusy, setRefreshBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [appearanceMessage, setAppearanceMessage] = useState("");
  const [pendingInvite, setPendingInvite] = useState(false);
  const [activeSection, setActiveSection] = useState("profile");
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadVersion = useRef(0);
  const displayAvatar = avatar ?? account.avatar;
  const dirty =
    name.trim() !== account.name || displayAvatar !== account.avatar;
  const validName = name.trim().length > 0 && name.trim().length <= 100;
  const validLength = newPassword.length >= 8 && newPassword.length <= 128;
  const different = !!newPassword && newPassword !== currentPassword;
  const matching = !!confirmPassword && newPassword === confirmPassword;
  const profileDisabled = profileBusy || uploadBusy || passwordBusy;

  useEffect(() => {
    const timer = setTimeout(
      () =>
        setPendingInvite(!!sessionStorage.getItem("syncflow_pending_invite")),
      0,
    );
    return () => {
      clearTimeout(timer);
      // This is an async-operation generation counter, intentionally read at cleanup.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++uploadVersion.current;
    };
  }, []);
  useEffect(() => {
    let active = true;
    const checkEmail = () => {
      void api<{ configured: boolean }>("auth/email-status")
        .then((status) => {
          if (active) setEmailConfigured(status.configured);
        })
        .catch(() => {});
    };
    checkEmail();
    window.addEventListener("focus", checkEmail);
    return () => {
      active = false;
      window.removeEventListener("focus", checkEmail);
    };
  }, []);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setInterval(
      () => setCooldown((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, [cooldown]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveSection(visible[0].target.id);
      },
      { rootMargin: "-8% 0px -62% 0px", threshold: 0 },
    );
    for (const id of ["profile", "email", "security", "appearance"]) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, []);

  function discard() {
    ++uploadVersion.current;
    setName(account.name);
    setAvatar(null);
    setUploadBusy(false);
    setProfileFeedback(null);
    if (fileInput.current) fileInput.current.value = "";
  }
  async function upload(file?: File) {
    if (!file || profileDisabled) return;
    const version = ++uploadVersion.current;
    setUploadBusy(true);
    setProfileFeedback(null);
    try {
      const result = await prepareAvatar(file);
      if (version === uploadVersion.current) setAvatar(result);
    } catch (error) {
      if (version === uploadVersion.current)
        setProfileFeedback({
          kind: "error",
          text:
            error instanceof Error
              ? error.message
              : "Unable to open this photo.",
        });
    } finally {
      if (version === uploadVersion.current) setUploadBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profileDisabled || !dirty || !validName) return;
    setProfileBusy(true);
    setProfileFeedback(null);
    try {
      const saved = await api<Account>("auth/profile", "PATCH", {
        name: name.trim(),
        avatar: displayAvatar,
      });
      updateAccount(saved);
      setName(saved.name);
      setAvatar(null);
      setProfileFeedback({
        kind: "success",
        text: "Your profile has been saved.",
      });
      window.dispatchEvent(new Event("account:updated"));
    } catch (error) {
      setProfileFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setProfileBusy(false);
    }
  }
  async function sendVerification() {
    if (emailConfigured === false || emailBusy || cooldown || passwordBusy)
      return;
    setEmailBusy(true);
    setEmailFeedback(null);
    try {
      const result = await api<{ message: string; emailSent: boolean }>(
        "auth/verification",
        "POST",
      );
      if (result.emailSent) setCooldown(60);
      setEmailFeedback({
        kind: result.emailSent ? "success" : "error",
        text: result.message,
      });
    } catch (error) {
      setEmailFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setEmailBusy(false);
    }
  }
  async function refreshVerification() {
    if (refreshBusy) return;
    setRefreshBusy(true);
    setEmailFeedback(null);
    try {
      const fresh = await refresh();
      setEmailFeedback({
        kind: fresh.verified ? "success" : "error",
        text: fresh.verified
          ? "Your email is verified. You’re ready to collaborate."
          : "Your email isn’t verified yet. Open the link in your verification email first.",
      });
      window.dispatchEvent(new Event("account:updated"));
    } catch (error) {
      setEmailFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setRefreshBusy(false);
    }
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordBusy || profileBusy || uploadBusy) return;
    if (!validLength || !different || !matching) {
      setPasswordFeedback({
        kind: "error",
        text: !validLength
          ? "Use between 8 and 128 characters."
          : !different
            ? "Choose a password different from your current password."
            : "Your new passwords do not match.",
      });
      return;
    }
    if (dirty) {
      setPasswordFeedback({
        kind: "error",
        text: "Save or discard your profile changes before changing your password.",
      });
      return;
    }
    setPasswordBusy(true);
    setPasswordFeedback(null);
    try {
      await api("auth/password", "POST", {
        currentPassword,
        password: newPassword,
      });
      // The server invalidates sessions and clears the cookie in this response.
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      window.dispatchEvent(new Event("account:updated"));
      router.replace("/login?changed=1");
      router.refresh();
    } catch (error) {
      setPasswordFeedback({ kind: "error", text: errorMessage(error) });
      setPasswordBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.breadcrumb}>
        <Link href="/dashboard">Workspace</Link>
        <ChevronRight size={13} />
        <span>Settings</span>
      </div>
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>MAKE YOURSELF AT HOME</p>
          <h1>
            Account settings<span>.</span>
          </h1>
          <p>A few details that make SyncFlow feel like you.</p>
        </div>
        <span className={styles.privateBadge}>
          <ShieldCheck size={15} /> Your account, your control
        </span>
      </header>
      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <div className={styles.identity}>
            <Avatar name={account.name} src={account.avatar} />
            <div>
              <strong>{account.name}</strong>
              <span>{account.email}</span>
            </div>
          </div>
          <nav aria-label="Settings sections" className={styles.sectionNav}>
            <a
              href="#profile"
              aria-current={
                activeSection === "profile" ? "location" : undefined
              }
              onClick={() => setActiveSection("profile")}
            >
              <UserRound size={17} />
              <span>Personal profile</span>
              <ChevronRight size={14} />
            </a>
            <a
              href="#email"
              aria-current={activeSection === "email" ? "location" : undefined}
              onClick={() => setActiveSection("email")}
            >
              <Mail size={17} />
              <span>Email address</span>
              <ChevronRight size={14} />
            </a>
            <a
              href="#security"
              aria-current={
                activeSection === "security" ? "location" : undefined
              }
              onClick={() => setActiveSection("security")}
            >
              <Fingerprint size={17} />
              <span>Security</span>
              <ChevronRight size={14} />
            </a>
            <a
              href="#appearance"
              aria-current={
                activeSection === "appearance" ? "location" : undefined
              }
              onClick={() => setActiveSection("appearance")}
            >
              <Palette size={17} />
              <span>Appearance</span>
              <ChevronRight size={14} />
            </a>
          </nav>
          <div className={styles.sidebarNote}>
            <ShieldCheck size={21} />
            <p>A little peace of mind.</p>
            <span>
              Your profile is yours to edit. Your password stays private.
            </span>
          </div>
          <Link href="/dashboard" className={styles.backLink}>
            <ArrowLeft size={14} /> Back to your workspace
          </Link>
        </aside>
        <div className={styles.sections}>
          <section
            id="profile"
            className={styles.card}
            aria-labelledby="profile-title"
          >
            <div className={styles.cardHeading}>
              <span className={styles.sectionIcon}>
                <UserRound size={19} />
              </span>
              <div>
                <h2 id="profile-title">Personal profile</h2>
                <p>How you show up to your team.</p>
              </div>
              <span className={styles.sectionNumber}>01</span>
            </div>
            <form onSubmit={saveProfile}>
              <div className={styles.cardBody}>
                <div className={styles.photoRow}>
                  <div className={styles.photoWrap}>
                    <Avatar
                      name={name || account.name}
                      src={displayAvatar}
                      large
                    />
                    <span>
                      <Camera size={13} />
                    </span>
                  </div>
                  <div className={styles.photoDetails}>
                    <strong>Give your profile a face</strong>
                    <p>
                      PNG, JPG or WebP, up to 5 MB. We’ll resize and crop it for
                      you.
                    </p>
                    <div className={styles.photoActions}>
                      <input
                        ref={fileInput}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className={styles.hiddenInput}
                        aria-label="Choose profile photo"
                        disabled={profileDisabled}
                        onChange={(event) =>
                          void upload(event.target.files?.[0])
                        }
                      />
                      <button
                        type="button"
                        className={styles.secondaryButton}
                        disabled={profileDisabled}
                        onClick={() => fileInput.current?.click()}
                      >
                        {uploadBusy ? (
                          <LoaderCircle className={styles.spin} size={15} />
                        ) : (
                          <ImagePlus size={15} />
                        )}
                        {uploadBusy ? "Preparing photo…" : "Upload photo"}
                      </button>
                      <button
                        type="button"
                        className={styles.textButton}
                        disabled={!displayAvatar || profileDisabled}
                        onClick={() => {
                          ++uploadVersion.current;
                          setAvatar("");
                          setProfileFeedback(null);
                        }}
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                  </div>
                </div>
                <div className={styles.nameRow}>
                  <label className={styles.label} htmlFor="display-name">
                    Display name
                    <input
                      id="display-name"
                      name="name"
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value);
                        setProfileFeedback(null);
                      }}
                      required
                      maxLength={100}
                      autoComplete="name"
                      disabled={profileDisabled}
                      aria-describedby="name-hint"
                    />
                  </label>
                  <p id="name-hint" className={styles.fieldHint}>
                    This name appears on your profile and when you join a board
                    or meeting.
                  </p>
                </div>
                <Notice feedback={profileFeedback} />
              </div>
              <footer className={styles.cardFooter}>
                <span className={dirty ? styles.unsaved : styles.saved}>
                  <span />
                  {dirty ? "You have unsaved changes" : "All changes saved"}
                </span>
                <div>
                  <button
                    type="button"
                    className={styles.cancelButton}
                    disabled={!dirty || profileDisabled}
                    onClick={discard}
                  >
                    Discard
                  </button>
                  <button
                    className={styles.primaryButton}
                    disabled={!dirty || !validName || profileDisabled}
                  >
                    {profileBusy ? (
                      <LoaderCircle className={styles.spin} size={15} />
                    ) : (
                      <Check size={15} />
                    )}
                    {profileBusy ? "Saving…" : "Save changes"}
                  </button>
                </div>
              </footer>
            </form>
          </section>
          <section
            id="email"
            className={styles.card}
            aria-labelledby="email-title"
          >
            <div className={styles.cardHeading}>
              <span className={styles.sectionIcon}>
                <Mail size={19} />
              </span>
              <div>
                <h2 id="email-title">Email address</h2>
                <p>Your connection to your account and your team.</p>
              </div>
              <span className={styles.sectionNumber}>02</span>
            </div>
            <div className={styles.cardBody}>
              <div className={styles.emailRow}>
                <div>
                  <span className={styles.smallLabel}>ACCOUNT EMAIL</span>
                  <p className={styles.emailAddress}>{account.email}</p>
                </div>
                <span
                  className={`${styles.statusBadge} ${account.verified ? styles.verified : styles.unverified}`}
                >
                  {account.verified ? (
                    <ShieldCheck size={14} />
                  ) : (
                    <CircleAlert size={14} />
                  )}
                  {account.verified ? "Verified" : "Verification needed"}
                </span>
              </div>
              <div
                className={`${styles.emailInfo} ${account.verified ? styles.emailConfirmed : ""}`}
              >
                <span>
                  {account.verified ? (
                    <CheckCheck size={19} />
                  ) : (
                    <Mail size={19} />
                  )}
                </span>
                <div>
                  <strong>
                    {account.verified
                      ? "You’re ready to collaborate"
                      : "One small step to bring your team together"}
                  </strong>
                  <p>
                    {account.verified
                      ? "You can send invitations and accept workspaces shared with your email address."
                      : "Verify your email to send invitations and accept workspaces shared with you. Your personal workspaces are ready to use."}
                  </p>
                </div>
              </div>
              {!account.verified && emailConfigured === false && (
                <Notice
                  feedback={{
                    kind: "error",
                    text: "Email delivery has not been enabled yet. Verification, password-reset and invitation emails need to be configured by the site owner.",
                  }}
                />
              )}
              <Notice feedback={account.verified ? null : emailFeedback} />
              {!account.verified && (
                <div className={styles.emailActions}>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    disabled={
                      emailConfigured === false ||
                      emailBusy ||
                      cooldown > 0 ||
                      passwordBusy
                    }
                    onClick={() => void sendVerification()}
                  >
                    {emailBusy ? (
                      <LoaderCircle className={styles.spin} size={15} />
                    ) : (
                      <Mail size={15} />
                    )}
                    {emailBusy
                      ? "Sending…"
                      : cooldown
                        ? `Resend in ${cooldown}s`
                        : "Send verification email"}
                  </button>
                  <button
                    type="button"
                    className={styles.textButton}
                    disabled={refreshBusy || passwordBusy}
                    onClick={() => void refreshVerification()}
                  >
                    <RefreshCw
                      size={14}
                      className={refreshBusy ? styles.spin : ""}
                    />
                    {refreshBusy ? "Checking…" : "I’ve verified my email"}
                  </button>
                </div>
              )}
              {pendingInvite && (
                <Link className={styles.inlineLink} href="/invite">
                  Continue your pending invitation <ArrowUpRight size={14} />
                </Link>
              )}
            </div>
          </section>
          <section
            id="security"
            className={styles.card}
            aria-labelledby="security-title"
          >
            <div className={styles.cardHeading}>
              <span className={styles.sectionIcon}>
                <KeyRound size={19} />
              </span>
              <div>
                <h2 id="security-title">Password & security</h2>
                <p>A fresh password. A little more peace of mind.</p>
              </div>
              <span className={styles.sectionNumber}>03</span>
            </div>
            <form onSubmit={changePassword}>
              <div className={styles.cardBody}>
                <div className={styles.securityNote}>
                  <ShieldCheck size={17} />
                  <p>
                    Changing your password signs you out on every device. You’ll
                    log in again with your new password.
                  </p>
                </div>
                <div className={styles.passwordFields}>
                  <PasswordField
                    id="current-password"
                    label="Current password"
                    value={currentPassword}
                    onChange={(value) => {
                      setCurrentPassword(value);
                      setPasswordFeedback(null);
                    }}
                    disabled={passwordBusy}
                    autoComplete="current-password"
                  />
                  <Link href="/forgot-password" className={styles.forgotLink}>
                    Forgot your password?
                  </Link>
                  <div className={styles.passwordPair}>
                    <PasswordField
                      id="new-password"
                      label="New password"
                      value={newPassword}
                      onChange={(value) => {
                        setNewPassword(value);
                        setPasswordFeedback(null);
                      }}
                      disabled={passwordBusy}
                      autoComplete="new-password"
                      minLength={8}
                    />
                    <PasswordField
                      id="confirm-password"
                      label="Confirm new password"
                      value={confirmPassword}
                      onChange={(value) => {
                        setConfirmPassword(value);
                        setPasswordFeedback(null);
                      }}
                      disabled={passwordBusy}
                      autoComplete="new-password"
                      minLength={8}
                    />
                  </div>
                </div>
                <ul
                  className={styles.requirements}
                  aria-label="New password requirements"
                >
                  {[
                    { label: "8–128 characters", met: validLength },
                    {
                      label: "Different from your current password",
                      met: different,
                    },
                    { label: "Passwords match", met: matching },
                  ].map((item) => (
                    <li
                      key={item.label}
                      className={item.met ? styles.requirementMet : ""}
                    >
                      <Check size={13} aria-hidden="true" />
                      {item.label}
                    </li>
                  ))}
                </ul>
                <Notice feedback={passwordFeedback} />
              </div>
              <footer className={styles.cardFooter}>
                <span className={styles.footerHint}>
                  <KeyRound size={13} /> Keep your password just for you.
                </span>
                <button
                  className={styles.primaryButton}
                  disabled={
                    passwordBusy ||
                    profileBusy ||
                    uploadBusy ||
                    !currentPassword ||
                    !validLength ||
                    !matching ||
                    !different
                  }
                >
                  {passwordBusy ? (
                    <LoaderCircle className={styles.spin} size={15} />
                  ) : (
                    <KeyRound size={15} />
                  )}
                  {passwordBusy ? "Updating…" : "Update password"}
                </button>
              </footer>
            </form>
          </section>
          <section
            id="appearance"
            className={styles.card}
            aria-labelledby="appearance-title"
          >
            <div className={styles.cardHeading}>
              <span className={styles.sectionIcon}>
                <Palette size={19} />
              </span>
              <div>
                <h2 id="appearance-title">Make it your space</h2>
                <p>Choose the look that feels right.</p>
              </div>
              <span className={styles.sectionNumber}>04</span>
            </div>
            <div className={styles.cardBody}>
              <div
                className={styles.themeOptions}
                role="group"
                aria-label="Color theme"
              >
                {[
                  {
                    value: "light",
                    label: "Light",
                    description: "A fresh perspective",
                    Icon: Sun,
                  },
                  {
                    value: "dark",
                    label: "Dark",
                    description: "Easy on the eyes",
                    Icon: Moon,
                  },
                  {
                    value: "system",
                    label: "System",
                    description: "Follow your device",
                    Icon: Monitor,
                  },
                ].map(({ value, label, description, Icon }) => (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={theme === value}
                    className={`${styles.themeOption} ${theme === value ? styles.themeSelected : ""}`}
                    onClick={() => {
                      setTheme(value);
                      setAppearanceMessage(
                        `${label} theme saved for this browser.`,
                      );
                    }}
                  >
                    <div
                      className={`${styles.themePreview} ${styles[`preview${label}`]}`}
                      aria-hidden="true"
                    >
                      <div />
                      <span />
                      <span />
                      <span />
                    </div>
                    <div className={styles.themeLabel}>
                      <Icon size={15} />
                      <strong>{label}</strong>
                      <span className={styles.themeRadio}>
                        {theme === value && <Check size={11} />}
                      </span>
                    </div>
                    <small>{description}</small>
                  </button>
                ))}
              </div>
              <p className={styles.appearanceHint} role="status">
                {appearanceMessage ||
                  "Your preference is saved automatically on this browser."}
              </p>
            </div>
          </section>
          <p className={styles.bottomNote}>
            <ShieldCheck size={14} /> Small details. A space that’s yours.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { account, setAccount, loading, error, refresh } = useAccount();
  const [retrying, setRetrying] = useState(false);
  async function retry() {
    setRetrying(true);
    try {
      await refresh();
    } catch {
    } finally {
      setRetrying(false);
    }
  }
  return (
    <AccountShell>
      {loading ? (
        <div className={styles.loading} role="status">
          <LoaderCircle className={styles.spin} size={24} />
          <h1>Getting your space ready</h1>
          <p>Loading your account settings…</p>
        </div>
      ) : !account ? (
        <div className={styles.emptyState}>
          <span className={styles.sectionIcon}>
            {error ? <CircleAlert size={24} /> : <UserRound size={24} />}
          </span>
          <h1>
            {error ? "Let’s try that again" : "Your settings, in one place"}
          </h1>
          <p>
            {error ||
              "Log in to personalize your profile and manage your account."}
          </p>
          {error ? (
            <button
              className={styles.primaryButton}
              onClick={() => void retry()}
              disabled={retrying}
            >
              {retrying ? "Retrying…" : "Try again"}
            </button>
          ) : (
            <Link href="/login?next=/settings" className={styles.primaryButton}>
              Log in to continue <ArrowUpRight size={15} />
            </Link>
          )}
        </div>
      ) : (
        <SettingsContent
          key={account.email}
          account={account}
          updateAccount={setAccount}
          refresh={refresh}
        />
      )}
    </AccountShell>
  );
}
