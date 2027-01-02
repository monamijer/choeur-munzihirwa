import { api } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { reframePhoto } from "../ui/reframe.js";
import { avatar, button, el, errorText, field, form, show, showMe, tab } from "./auth.js";

const ZONE = "Africa/Lubumbashi";
export const VOICES = ["soprano", "alto", "tenor", "bass"];

export function voiceSelect(name, current = "", placeholder = t.voiceUnknown) {
  return el(
    "label",
    {},
    t.voice,
    el(
      "select",
      { name },
      el("option", { value: "", textContent: placeholder }),
      ...VOICES.map((value) => el("option", { value, textContent: t[`voice_${value}`], selected: value === current })),
    ),
  );
}

function back() {
  return button(t.back, showMe, "link");
}

const banner = (title) => el("header", { className: "page-banner me" }, el("h2", { textContent: title }));
const page = (...nodes) => show(el("div", { className: "split-page" }, ...nodes));

// Facts are read first and edited on demand, each with its own audience.
export async function showProfile() {
  tab("me");
  const response = await api("me/profile");
  if (response.ok) {
    showAbout(response.data);
  } else {
    show(el("p", { className: "error", textContent: errorText(response) }), back());
  }
}

function portrait(profile) {
  const frame = el("div", { className: "arch" });
  frame.append(profile.photo ? el("img", { src: profile.photo, alt: "" }) : avatar(profile.full_name));
  return frame;
}

function longDate(iso) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(language, { dateStyle: "long" });
}

function audience(profile, name) {
  return profile.public_fields.includes(name) ? t.visibleChoir : t.onlyMe;
}

function fact(label, value, seenBy) {
  return el(
    "li",
    {},
    el("span", {}, el("small", { textContent: label }), el("strong", { textContent: value || t.notFilled })),
    el("small", { className: "seen", textContent: seenBy }),
  );
}

// Choosing a picture opens the framing screen; confirming there saves it
function photoChanger(profile) {
  const box = el("div", { className: "photo-change" });
  const message = el("p", { className: "error", role: "alert" });
  const picker = el("input", { type: "file", accept: "image/*", className: "sr-only" });
  picker.onchange = async () => {
    if (!picker.files.length) {
      return;
    }
    const photo = await reframePhoto(picker.files[0]);
    picker.value = "";
    if (!photo) {
      return;
    }
    const result = await api("me/profile", { photo }, "PATCH");
    if (result.ok) {
      showAbout(result.data);
    } else {
      message.textContent = errorText(result);
    }
  };
  box.append(el("label", { className: "photo-button" }, t.changePhoto, picker), message);
  return box;
}

// From the Me screen: pick, frame and save in one go, then come back
export function changePhotoFrom(goBack) {
  const picker = el("input", { type: "file", accept: "image/*" });
  picker.onchange = async () => {
    if (!picker.files.length) {
      return;
    }
    const photo = await reframePhoto(picker.files[0]);
    if (photo) {
      await api("me/profile", { photo }, "PATCH");
      goBack();
    }
  };
  picker.click();
}

// Says whether the member may sing at the coming Sunday Mass; left out when it cannot be read
async function fillEligibility(box) {
  const response = await api("me/eligibility");
  if (!response.ok) {
    return;
  }
  const { mass_day: massDay, attended, required, dues_ok: duesOk, eligible } = response.data;
  const day = new Date(`${massDay}T12:00:00`).toLocaleDateString(language, { weekday: "long", day: "numeric", month: "long" });
  const lines = [required === 0 ? t.noRollCounted : t.weekRolls.replace("{a}", attended).replace("{r}", required)];
  if (duesOk !== null) {
    lines.push(duesOk ? t.duesUpToDate : t.duesBehind);
  }
  box.replaceChildren(
    el("h3", { textContent: t.singSunday }),
    el("strong", { className: eligible ? "elig-yes" : "elig-no", textContent: (eligible ? t.canSing : t.cannotSingYet).replace("{day}", day) }),
    ...lines.map((line) => el("small", { textContent: line })),
  );
}

function showAbout(profile) {
  const eligibility = el("section", { className: "card eligibility" });
  fillEligibility(eligibility);
  const voice = profile.voice_validated ? t[`voice_${profile.voice}`] : t.voicePending;
  page(
    el(
      "div",
      { className: "cover" },
      portrait(profile),
      photoChanger(profile),
      el("h2", { textContent: profile.full_name }),
      el("small", { textContent: voice }),
      ...(profile.bio ? [el("p", { className: "bio", textContent: profile.bio })] : []),
    ),
    el("div", { className: "page-main" },
    button(t.editProfile, () => showEditor(profile)),
    eligibility,
    el("h3", { textContent: t.aboutMe }),
    el(
      "ul",
      { className: "facts" },
      fact(t.birth_date, profile.birth_date && longDate(profile.birth_date), t.visibleChoir),
      fact(t.alb_date, profile.alb_date && longDate(profile.alb_date), audience(profile, "alb_date")),
      fact(t.birthplace, profile.birthplace, audience(profile, "birthplace")),
      fact(t.sex, profile.sex && t[`sex_${profile.sex}`], audience(profile, "sex")),
      fact(t.father_name, profile.father_name, audience(profile, "father_name")),
      fact(t.mother_name, profile.mother_name, audience(profile, "mother_name")),
    )),
    back(),
  );
  scrollTo(0, 0);
}

// The audience selector sits directly under the field it controls.
function withAudience(profile, name, control) {
  const options = [
    ["1", t.visibleChoir],
    ["", t.onlyMe],
  ];
  const shared = profile.public_fields.includes(name);
  const select = el(
    "select",
    { name: `public_${name}`, className: "audience", ariaLabel: `${t.whoSees} : ${t[name]}` },
    ...options.map(([value, textContent]) => el("option", { value, textContent, selected: Boolean(value) === shared })),
  );
  return el("div", { className: "field" }, control, select);
}

// Straight to the form from the Me screen, so editing takes two taps
export async function showProfileEditor() {
  tab("me");
  const response = await api("me/profile");
  if (response.ok) {
    showEditor(response.data, showMe);
  } else {
    show(el("p", { className: "error", textContent: errorText(response) }), back());
  }
}

function showEditor(profile, goBack = () => showAbout(profile)) {
  let { photo } = profile;
  const preview = el("div", {}, portrait(profile));
  const picker = el("input", { type: "file", accept: "image/*", className: "sr-only" });
  picker.onchange = async () => {
    if (!picker.files.length) {
      return;
    }
    const framed = await reframePhoto(picker.files[0]);
    picker.value = "";
    if (framed) {
      photo = framed;
      preview.replaceChildren(portrait({ ...profile, photo }));
    }
  };
  const sex = el(
    "label",
    {},
    t.sex,
    el(
      "select",
      { name: "sex" },
      el("option", { value: "", textContent: "" }),
      ...["F", "M"].map((value) =>
        el("option", { value, textContent: t[`sex_${value}`], selected: profile.sex === value }),
      ),
    ),
  );
  const bio = el("label", {}, t.bio, el("textarea", { name: "bio", maxLength: 280, rows: 3, value: profile.bio }));
  const today = new Date().toLocaleDateString("sv");

  show(
    form(
      t.editProfile,
      [
        preview,
        withAudience(profile, "photo", el("label", { className: "photo-button" }, t.changePhoto, picker)),
        withAudience(profile, "bio", bio),
        el(
          "div",
          { className: "field" },
          field("birth_date", { type: "date", value: profile.birth_date ?? "", max: today }),
          el("small", { textContent: t.birthDatePublic }),
        ),
        withAudience(
          profile,
          "alb_date",
          el(
            "div",
            {},
            el("small", { textContent: t.alb_date }),
            el("strong", { textContent: profile.alb_date ? longDate(profile.alb_date) : t.notFilled }),
            el("small", { textContent: t.albSetByStaff }),
          ),
        ),
        withAudience(profile, "birthplace", field("birthplace", { maxLength: 80, value: profile.birthplace })),
        withAudience(profile, "sex", sex),
        withAudience(profile, "father_name", field("father_name", { maxLength: 120, value: profile.father_name })),
        withAudience(profile, "mother_name", field("mother_name", { maxLength: 120, value: profile.mother_name })),
      ],
      t.save,
      async (values) => {
        const names = ["photo", "bio", "alb_date", "birthplace", "sex", "father_name", "mother_name"];
        const body = {
          photo,
          birthplace: values.birthplace,
          ...(values.sex && { sex: values.sex }), // The server refuses an empty value.
          father_name: values.father_name,
          mother_name: values.mother_name,
          bio: values.bio,
          public_fields: names.filter((name) => values[`public_${name}`]),
        };
        if (values.birth_date) {
          body.birth_date = values.birth_date;
        }
        const result = await api("me/profile", body, "PATCH");
        if (!result.ok) {
          return result;
        }
        showAbout(result.data);
      },
    ),
    button(t.back, goBack, "link"),
  );
}

/** A compact log, newest first. `goBack` returns to the screen that opened it. */
export async function showLogins(goBack) {
  tab("me");
  const link = button(t.back, goBack, "link");
  const response = await api("me/logins");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), link);
  const when = (at) => new Date(at).toLocaleString(language, {
    timeZone: ZONE, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const rows = response.data.map((entry) =>
    el("tr", { className: ["ok", "logout"].includes(entry.result) ? "" : "failed" },
      el("td", {}, el("time", { dateTime: entry.at, textContent: when(entry.at) })),
      el("td", { textContent: t[`login_${entry.result}`] ?? entry.result })));

  show(
    el("section", { className: "log" },
      el("h2", { textContent: t.loginHistory }),
      rows.length
        ? el("table", {},
          el("caption", { textContent: `${t.loginEntries} : ${rows.length}` }),
          el("thead", {}, el("tr", {}, el("th", { textContent: t.loginWhen }), el("th", { textContent: t.loginResult }))),
          el("tbody", {}, ...rows))
        : el("p", { textContent: t.noLogins })),
    link,
  );
  scrollTo(0, 0);
}

export async function showChoir() {
  tab("me");
  const response = await api("choir");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), back());
  function birthday(iso) {
    if (!iso) return "";
    return new Date(`${iso}T12:00:00`).toLocaleDateString(language, { day: "numeric", month: "long" });
  }

  function line(member) {
    const parts = [member.voice && t[`voice_${member.voice}`], birthday(member.birth_date), member.birthplace];
    return parts.filter(Boolean).join(" · ");
  }

  page(
    banner(t.choirDirectory),
    response.data.length
      ? el(
          "ul",
          { className: "full cards" },
          ...response.data.map((m) =>
            el(
              "li",
              {},
              m.photo ? el("img", { className: "avatar", src: m.photo, alt: "" }) : avatar(m.full_name),
              el(
                "span",
                {},
                el("strong", { textContent: m.full_name }),
                el("small", { textContent: line(m) }),
                ...(m.bio ? [el("small", { textContent: m.bio })] : []),
              ),
            ),
          ),
        )
      : el("p", { className: "full", textContent: t.noChoir }),
    back(),
  );
}
