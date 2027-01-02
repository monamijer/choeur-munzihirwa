import { forgetInbox, showHelp, showMessages, showNotifications } from "./inbox.js";
import { showAbout } from "./about.js";
import { pageHero, crown } from "../ui/pageHero.js";
import { showOnlineSongs } from "./onlineSongs.js";
import { showPrivacy } from "./privacy.js";
import { api, leaveScreen, session } from "../core/api.js";
import { showSettings } from "./settings.js";
import { showAdministration } from "./administration.js";
import { birthdays } from "./birthdays.js";
import t, { LANGUAGES, language, setLanguage } from "../core/i18n.js";
import { duesLine, showCash, showDues } from "./cash.js";
import { forget, showAttendance, sync, unsent } from "./attendance.js";
import { showSongs, summary, songCard } from "./songs.js";
import { showMembers } from "./members.js";
import { showHistory } from "./history.js";
import { changePhotoFrom, showChoir, showProfile, showProfileEditor, voiceSelect } from "./profile.js";
import { colour, readingsUrl, season } from "../ui/liturgy.js";
import { setTab } from "../ui/tabs.js";
import { hero } from "../ui/hero.js";
import { homeHero } from "../ui/hero.js";
import { homeAnnouncements } from "./announcements.js";
import { setMenu } from "../ui/menu.js";
import { rememberTab } from "../ui/nav.js";

const view = () => document.querySelector("#view");

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export const button = (text, onclick, className = "") => el("button", { type: "button", textContent: text, onclick, className });
export const show = (...nodes) => view().replaceChildren(...nodes);

export function field(name, props) {
  return el("label", {}, t[name], el("input", { name, ...props }));
}

const pinProps = { type: "password", inputMode: "numeric", pattern: "[0-9]{6}", maxLength: 6, required: true };

export function errorText({ status, data }) {
  if (status === 0) return t.checkConnection;
  if (status >= 500) return t.serverBusy;
  if (status === 429) return t.throttled;
  if (data?.code === "no_member") return t.error_no_member;
  const first = [Object.values(data ?? {})[0]].flat()[0]; // Django sends lists of codes.
  if (typeof first === "string" && t[`error_${first}`]) return t[`error_${first}`];
  const key = data?.video_url ? "video" : data?.code ?? data?.pin?.[0] ?? Object.keys(data ?? {})[0];
  return t[`error_${key}`] ?? t.error_unknown;
}

export function form(title, fields, submitText, onSubmit) {
  const message = el("p", { className: "error", role: "alert" });
  const submit = el("button", { textContent: submitText });
  return el("form", {
    async onsubmit(event) {
      event.preventDefault();
      submit.disabled = true;
      message.textContent = "";
      const failure = await onSubmit(Object.fromEntries(new FormData(event.target)));
      if (failure) message.textContent = errorText(failure);
      submit.disabled = false;
    },
  }, el("h2", { textContent: title }), ...fields, message, submit);
}

export function showLogin(notice = "") {
  setTab(null);
  document.body.classList.add("welcome");
  const code = field("code", { inputMode: "numeric", maxLength: 6, autocomplete: "one-time-code" });
  code.hidden = true;
  show(
    hero(),
    el("p", { textContent: notice, role: "status" }),
    form(t.login, [
      field("identifier", { required: true, autocomplete: "username", autocapitalize: "none" }),
      field("pin", { ...pinProps, autocomplete: "current-password" }),
      code,
    ], t.enter, async ({ identifier, pin, code: digits }) => {
      const body = { identifier: identifier.trim(), pin, ...(digits && { code: digits }) };
      const response = await api("auth/login", body);
      if (response.data?.code === "totp_required") code.hidden = false;
      if (!response.ok) return response;
      session.set(response.data, false);
      showHome();
    }),
    button(t.createAccount, showRegister, "link"),
    languageLinks(),
  );
  // The arrow is the whole instruction, the label is for screen readers
  const go = document.querySelector("#view form button");
  go.className = "go";
  go.setAttribute("aria-label", t.enter);
  go.replaceChildren(arrow());
}

function arrow() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M5 12h14M13 6l6 6-6 6");
  svg.append(path);
  return svg;
}

function showRegister() {
  document.body.classList.add("welcome");
  show(
    hero(),
    form(t.createAccount, [
      field("full_name", { required: true, minLength: 3, autocomplete: "name" }),
      field("phone", { type: "tel", autocomplete: "tel" }),
      field("email", { type: "email", autocomplete: "email" }),
      field("pin", { ...pinProps, autocomplete: "new-password" }),
      field("pinConfirm", { ...pinProps, autocomplete: "new-password" }),
      voiceSelect("voice"),
    ], t.send, async ({ pinConfirm, ...values }) => {
      if (values.pin !== pinConfirm) return { status: 400, data: { code: "pin_mismatch" } };
      const filled = Object.entries(values).filter(([, value]) => value.trim());
      const response = await api("auth/register", Object.fromEntries(filled));
      if (!response.ok) return response;
      showLogin(`${t.registered} ${response.data.username}`);
    }),
    button(t.back, () => showLogin(), "link"),
  );
}

// Five tabs at most: everyone sees Home, Songs, Cash and Me,
// and Attendance appears only for the roles that take it
export function tab(active) {
  // The old screen goes away at once; the ring shows while the new one loads
  leaveScreen();
  view().replaceChildren();
  setTab(active, tabScreens());
  rememberTab(active);
  setMenu(menuItems());
}

function tabScreens() {
  const { permissions = [] } = session.get().user;
  const attendance = permissions.includes("attendance.read") ? { attendance: showAttendance } : {};
  const cash = permissions.includes("cash.read") || permissions.includes("cash.write") ? showCash : showDues;
  return { home: showHome, songs: showSongs, ...attendance, cash, me: showMe };
}

/** Opens a tab by name; an unknown name, or one this role does not have, opens Home. */
export function openTab(name) {
  (tabScreens()[name] ?? showHome)();
}

/** The phone's back button: one level up, then to Home, then out of the app. */
export function goUp() {
  const back = [...view().querySelectorAll("button.link")].find((button) => button.textContent === t.back);
  if (back) {
    back.click();
    return true;
  }
  const open = document.body.dataset.tab;
  if (open && open !== "home") {
    showHome();
    return true;
  }
  return false;
}

// Administration lives behind the three dots; the tabs keep the daily tasks.
function menuItems() {
  const { user } = session.get();
  const can = (permission) => user.permissions?.includes(permission);
  return [
    [t.notifications, showNotifications, "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4", "inbox"],
    [t.messages, showMessages, "M3 6h18v12H3zM3 7l9 7 9-7", "inbox"],
    can("members.read") && [t.members, () => showMembers(user), ICONS.people, "staff"],
    can("admin.read") && [t.administration, showAdministration, ICONS.shield, "staff"],
    // The Administration screen already holds these two for the administrator
    user.can_approve && !can("admin.read") && [t.pendingAccounts, () => showPending(), ICONS.shield, "staff"],
    user.can_approve && !can("admin.read") && [t.rolesTitle, () => showAccounts(), ICONS.person, "staff"],
    [t.settings, showSettings, ICONS.gear, "app"],
    [t.help, showHelp, "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 1-1 2M12 17v.5", "app"],
    [t.about, () => showAbout(showHome), ICONS.info, "app"],
    [t.logout, logout, ICONS.exit, "exit"],
  ].filter(Boolean);
}

function logout(item) {
  // The same two-tap rule serves the menu and the profile screen.
  // Unsent attendance is only discarded after a second, explicit tap.
  if (unsent() && item.textContent !== t.confirmLogout) {
    item.textContent = t.confirmLogout;
    return true;
  }
  forget();
  forgetInbox();
  localStorage.removeItem("carousel"); // Photos of members do not stay after signing out.
  // Sign out locally even when offline; the server session then expires on its own.
  api("auth/logout", {}).finally(() => { session.clear(); showLogin(); });
}

export function avatar(name) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  return el("span", { className: "avatar", textContent: initials, ariaHidden: "true" });
}

// Static drawings only: the cross of the season and the gathered choir.
function drawing(className, viewBox, markup) {
  const box = el("span", { className, ariaHidden: "true" });
  box.innerHTML = `<svg viewBox="${viewBox}">${markup}</svg>`;
  return box;
}

const CROSS = '<path class="wood" d="M44 8h12v24h28v12H56v72H44V44H16V32h28z"/><path class="drape" d="M20 32c18 20 44 20 62 0l4 10C74 54 64 58 62 60c4 22 2 40-4 56-6-18-6-36-6-52-14 2-26-8-36-22z"/>';
const PEOPLE = [12, 34, 56, 78, 100, 122, 144, 166].map((x, i) =>
  `<circle cx="${x}" cy="${i % 2 ? 22 : 30}" r="8"/><path d="M${x - 13} 70c0-42 26-42 26 0z"/>`).join("");

export function showHome() {
  tab("home");
  const current = season();
  const open = (index) => document.querySelectorAll("#tabs button")[index]?.click();
  const page = el("div", { className: "home-page" },
    homeHero(),
    el("section", { className: `home-liturgy ${current}` },
      drawing("home-cross", "0 0 100 120", CROSS),
      el("div", {},
        el("h3", { textContent: t.liturgy }),
        el("p", { className: "home-liturgy-season", textContent: t[`season_${current}`] }),
        el("p", { textContent: t[`season_text_${current}`] }),
        el("p", { className: "home-colour" },
          el("span", { className: `colour-dot ${colour()}`, ariaHidden: "true" }),
          `${t.colourOfDay} : ${t[`colour_${colour()}`]}`),
        el("a", { className: "home-readings", href: readingsUrl(), target: "_blank", rel: "noopener noreferrer", textContent: `${t.readingsToday} \u203A` }),
        el("small", { className: "home-source", textContent: t.readingsSource }),
        button(`${t.discover} \u203A`, () => open(1), "secondary"))),
    el("section", { className: "home-activity" },
      el("h3", { textContent: t.homeActivity }),
      summary()),
    songCard(),
    homeAnnouncements(),
    el("section", { className: "home-choir" },
      el("h3", { textContent: t.communityTitle }),
      el("p", { textContent: t.communityMotto }),
      drawing("home-people", "0 0 178 60", PEOPLE),
      button(`${t.communityButton} \u203A`, showChoir)),
    birthdays(),
    el("section", { className: "home-dues" },
      el("h3", { textContent: t.homeDues }),
      duesLine()),
  );
  show(page);
  sync();
}



// Static markup only: the icons of the profile screen.
const ICONS = {
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0",
  money: "M3 6h18v12H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  heart: "M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
  people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19a6 6 0 0 1 12 0M16 11a3 3 0 0 0 0-6M17 13a5 5 0 0 1 4 6",
  book: "M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14",
  shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7v.5",
  exit: "M14 4H5v16h9M10 12h11M17 8l4 4-4 4",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  camera: "M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
};

export function icon(name) {
  const box = el("span", { className: "me-icon", ariaHidden: "true" });
  box.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICONS[name]}"/></svg>`;
  return box;
}

export function entry(name, title, hint, action) {
  const item = el("button", { type: "button", className: "me-entry", onclick: action });
  item.append(icon(name), el("span", {}, el("strong", { textContent: title }), ...(hint ? [el("small", { textContent: hint })] : [])));
  return item;
}

// Plain groups of rows, as in a messaging app's settings: no titles, no figures
const section = (title, ...items) => el("section", { className: "card" },
  ...(title ? [el("h3", { textContent: title })] : []), el("div", { className: "me-list" }, ...items));

export function showMe() {
  tab("me");
  const { user } = session.get();
  const roles = (user.roles ?? []).map((role) => t[`role_${role}`]).join(", ") || t.role_member;
  const picture = el("div", { className: "me-picture" }, avatar(user.full_name));
  // The whole row signs out; only its label changes when a second tap is asked for.
  const logoutLabel = el("span", { textContent: t.logout });
  const logoutButton = el("button", { type: "button", className: "me-logout", onclick: () => logout(logoutLabel) },
    icon("exit"), logoutLabel);

  const camera = el("button", { type: "button", className: "me-camera", ariaLabel: t.changePhoto, onclick: () => changePhotoFrom(showMe) });
  camera.append(icon("camera"));
  const hero = el("header", { className: "hero me" },
    el("div", { className: "me-photo" }, picture, camera),
    // The name opens the profile as others read it; "My profile" below opens the form
    el("button", { type: "button", className: "me-name", onclick: showProfile },
      el("h2", { textContent: user.full_name }), el("strong", { textContent: roles }),
      el("p", { textContent: t.meSaying })));

  show(el("div", { className: "screen me-page" },
    hero,
    section(t.sectionAccount,
      entry("person", t.myProfile, t.hintProfile, showProfileEditor),
      entry("money", t.myDues, t.hintDues, showDues),
      entry("heart", t.mySongs, t.hintSaved, showOnlineSongs),
      entry("gear", t.settings, t.hintSettings, showSettings)),
    section(t.sectionChoir,
      entry("people", t.choirDirectory, t.hintDirectory, showChoir),
      entry("book", t.choirHistory, t.hintHistory, showHistory)),
    section("",
      entry("shield", t.privacyTitle, t.hintPrivacy, () => showPrivacy(showMe)),
      entry("info", t.about, t.hintAbout, () => showAbout(showMe))),
    logoutButton));
  scrollTo(0, 0);

  // The photo may not arrive without a network: the initials then stay
  api("me/profile", undefined, "GET", { quiet: true }).then(({ ok, data }) => {
    if (ok && data.photo) picture.replaceChildren(el("img", { src: data.photo, alt: "" }));
  });
}

// `goBack` returns to the screen that opened the list: Me, or the Administration screen
export async function showPending(goBack = showMe) {
  const response = await api("accounts/pending");
  const back = button(t.back, goBack, "link");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), back);
  const cards = response.data.map((account) => {
    const voice = voiceSelect("voice", account.voice_requested, t.chooseVoice).querySelector("select");
    const approve = button(t.approve, async () => {
      approve.disabled = true;
      const result = await api(`accounts/${account.id}/approve`, { voice: voice.value });
      approve.textContent = result.ok ? t.approved : errorText(result);
      approve.disabled = result.ok;
      voice.disabled = result.ok;
    });
    const contact = account.phone || account.email || account.username;
    return el("section", { className: "card request" },
      el("div", { className: "member-row" }, avatar(account.full_name),
        el("span", {}, el("strong", { textContent: account.full_name }), el("small", { textContent: contact }))),
      voice, approve);
  });
  show(el("div", { className: "sub" },
    pageHero("shield", t.pendingAccounts, t.pendingCount.replace("{n}", response.data.length)),
    ...(cards.length ? cards : [el("p", { textContent: t.nothingPending })]),
    back));
}

export async function showAccounts(goBack = showMe) {
  const response = await api("accounts");
  const back = button(t.back, goBack, "link");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), back);
  const roleName = (role) => t[`role_${role}`] ?? role;
  const row = (account) => el("li", {}, el("button", { type: "button", className: "member-row edit", onclick: () => showAccount(account, goBack) },
    avatar(account.full_name), el("strong", { textContent: account.full_name }),
    el("span", { className: "tag wait", textContent: [account.roles.map(roleName).join(", ") || t.role_member, account.stand_in && t.standInTag].filter(Boolean).join(", ") })));
  const content = el("div");
  const search = el("input", { type: "search", placeholder: t.search, ariaLabel: t.search });
  let byRole = false;
  const render = () => {
    const found = response.data.filter((a) => a.full_name.toLowerCase().includes(search.value.toLowerCase()));
    const roles = [...new Set(found.flatMap((a) => a.roles))];
    content.replaceChildren(...(byRole
      ? roles.flatMap((role) => [el("h3", { textContent: roleName(role) }),
        el("ul", { className: "people" }, ...found.filter((a) => a.roles.includes(role)).map(row))])
      : [el("ul", { className: "people" }, ...found.map(row))]));
  };
  const tabs = [t.membersTab, t.rolesTab].map((name, index) => el("button", { type: "button", textContent: name, onclick: () => {
    byRole = index === 1;
    tabs.forEach((other, i) => other.setAttribute("aria-pressed", String(i === index)));
    render();
  } }));
  tabs[0].setAttribute("aria-pressed", "true");
  tabs[1].setAttribute("aria-pressed", "false");
  search.oninput = render;
  render();
  show(el("div", { className: "sub" },
    pageHero("people", t.rolesTitle, t.rolesMotto),
    el("div", { className: "tabs-row" }, ...tabs), search, content, back));
}

function showAccount(account, goBack) {
  const boxes = ["Administrator", "President", "Choir master", "Discipline officer", "Treasurer", "Secretary", "Parent"].map((role) =>
    el("input", { type: "checkbox", value: role, checked: account.roles.includes(role) }));
  const standIn = el("input", { type: "checkbox", checked: account.stand_in });
  const message = el("p", { className: "error", role: "alert" });
  const send = async (action, body) => {
    const result = await api(`accounts/${account.id}/${action}`, body);
    if (result.ok) return showAccounts(goBack);
    message.textContent = errorText(result);
  };
  // Roles first: the designation only holds while the account has a staff role
  const saveRoles = async () => {
    const result = await api(`accounts/${account.id}/roles`, { roles: boxes.filter((box) => box.checked).map((box) => box.value) });
    if (!result.ok) {
      message.textContent = errorText(result);
      return;
    }
    if (standIn.checked !== account.stand_in) {
      const designated = await api(`accounts/${account.id}/stand-in`, { value: standIn.checked });
      if (!designated.ok) {
        message.textContent = errorText(designated);
        return;
      }
    }
    showAccounts(goBack);
  };
  const suspend = button(t.suspend, () => {
    // Two taps: deactivating an account must never happen by accident.
    if (suspend.textContent === t.suspend) suspend.textContent = t.confirmSuspend;
    else send("suspend", {});
  }, "link");
  show(
    el("h2", { textContent: account.full_name }),
    ...boxes.map((box) => el("label", { className: "check" }, box, t[`role_${box.value}`])),
    el("label", { className: "check" }, standIn, t.standIn),
    el("small", { className: "muted", textContent: t.standInHint }),
    message,
    button(t.save, saveRoles),
    suspend,
    button(t.back, () => showAccounts(goBack), "link"),
  );
  crown("shield", t.rolesMotto);
}

export async function showTotpSetup(goBack = showMe) {
  const response = await api("auth/totp/setup", {});
  const back = button(t.back, goBack, "link");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), back);
  const { uri, secret } = response.data;
  show(
    el("p", { textContent: t.protectHelp }),
    el("a", { href: uri, textContent: t.openAuthenticator }),
    el("p", { className: "secret", textContent: secret.match(/.{1,4}/g).join(" ") }),
    form(t.protect, [field("code", { inputMode: "numeric", maxLength: 6, required: true })], t.save, async ({ code }) => {
      const result = await api("auth/totp/confirm", { code });
      if (!result.ok) return result;
      session.set({ ...session.get(), user: result.data }, sessionStorage.getItem("session") !== null);
      goBack();
    }),
    back,
  );
  crown("shield", t.securityMotto);
}

// Small links at the foot of the login page, like a website footer
function languageLinks() {
  return el("p", { className: "langs" }, ...LANGUAGES.map(([value, textContent]) =>
    el("button", { type: "button", className: "link", textContent, lang: value, onclick: () => setLanguage(value),
      ...(value === language && { ariaCurrent: "true" }) })));
}

// Each language is named in itself, so anyone can find their own.
export function languagePicker() {
  return el("select", { ariaLabel: "Langue · Language · Lugha", onchange: (event) => setLanguage(event.target.value) },
    ...LANGUAGES.map(([value, textContent]) => el("option", { value, textContent, selected: value === language })));
}
